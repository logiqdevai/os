import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { LedgerRecordType, LedgerReportBasis } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { LedgerRecordsService, recordKey } from './services/ledger-records.service';
import { LedgerConfigService } from './services/ledger-config.service';
import { LedgerSuppliersService } from './services/ledger-suppliers.service';
import { RecurringExpensesService } from './services/recurring-expenses.service';
import { ExpenseClaimsService } from './services/expense-claims.service';
import { LedgerPlanningService } from './services/ledger-planning.service';
import { LedgerReportsService } from './services/ledger-reports.service';
import * as S from './dto/ledger.schemas';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';

/** Multer decodes header values as latin1; restore UTF-8 file names. */
const utf8Name = (file: IncomingFile | undefined) => {
    if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return file as IncomingFile;
};

const READ_ANY = ['finance.income.read', 'finance.expenses.read'];
const CREATE_ANY = ['finance.income.create', 'finance.expenses.create'];
const UPDATE_ANY = ['finance.income.update', 'finance.expenses.update'];

/** 09 ledger records — REST adapter over LedgerRecordsService (the MCP tools call the same methods). */
@ApiTags('Ledger · Records')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerRecordsController {
    constructor(
        private readonly records: LedgerRecordsService,
        private readonly reports: LedgerReportsService,
        private readonly claims: ExpenseClaimsService,
    ) { }

    @Get('records')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'List income and expense records',
        description: [
            'Returns a paginated list of ledger records (income and expenses) with their category, subcategory, company, project, payment method and counts of attachments and settlements. You only see the record types you can read: income, expenses or both.',
            '',
            '- Voided records are left out unless you filter by `status` or set `include_voided=true`.',
            '- `type`, `status`, `payment_status` and `source` filter by those fields (the last three take comma-separated values).',
            '- `category_id` matches the category or the subcategory; `company_id`, `project_id`, `branch_id` and `recurring_expense_id` filter by relation; `manual=true` returns records created by people (app or API), `manual=false` those created automatically.',
            '- `from` and `to` filter on the transaction date (inclusive); `search` matches the description, number, reference and counterparty.',
            '- `order_by` accepts `transaction_date` (default), `gross_amount`, `created_at`, `number` or `due_date`.',
            '',
            '`totals` adds up net, VAT, gross and remaining amounts per type over the matching records. Amounts are decimal strings. With a scoped read grant you only see records of your branches, customers or projects.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerRecordQuerySchema)) query: S.LedgerRecordQuery) {
        return this.records.findAll(ctx, query);
    }

    @Get('records/export')
    @RequireAnyPermission('finance.income.export', 'finance.expenses.export')
    @Header('Content-Type', 'text/csv; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="ledger.csv"')
    @ApiOperation({
        summary: 'Export records as CSV',
        description: 'Returns the records matching the same filters as the list endpoint as a UTF-8 CSV file (`ledger.csv`), up to 10,000 rows, with number, type, status, date, description, category, counterparty, reference, currency, net, VAT percent, VAT, gross, paid, remaining and payment status. Only the record types you may export are included. Records the `ledger.records.exported` audit event.',
    })
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerRecordQuerySchema)) query: S.LedgerRecordQuery) {
        const rows = await this.records.exportRows(ctx, query);
        return this.reports.toCsv(
            ['Number', 'Type', 'Status', 'Date', 'Description', 'Category', 'Counterparty', 'Reference', 'Currency', 'Net', 'VAT %', 'VAT', 'Gross', 'Paid', 'Remaining', 'Payment status'],
            rows.map((r) => [r.number, r.type, r.status, r.transaction_date.toISOString().slice(0, 10), r.description, r.category_path_snapshot ?? r.category?.name, r.counterparty_name ?? r.company?.name, r.reference_number, r.currency, r.net_amount.toString(), r.vat_percent.toString(), r.vat_amount.toString(), r.gross_amount.toString(), r.amount_paid.toString(), r.amount_remaining.toString(), r.payment_status]),
        );
    }

    @Get('records/:id')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'Get a record',
        description: 'Returns one ledger record with its category, company, project, settlements (payments, refunds, write-offs), attachments with their file details, line items, approval steps and the last 100 audit events (`history`). `can_edit_amounts` is `false` for records synced from billing, whose amounts follow the invoice. Records you cannot read answer `404` `ledger_record_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID) or its number, e.g. `EXP-2026-0042`.' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.records.findOne(ctx, id);
    }

    @Post('records')
    @RequireAnyPermission(...CREATE_ANY)
    @ApiOperation({
        summary: 'Create an income or expense record',
        description: [
            'Creates an income or expense record. It gets a number (`INC-…` or `EXP-…`) and is `POSTED` by default; send `status: "DRAFT"` to keep it out of reports.',
            '',
            '**VAT.** Send `net_amount` or `gross_amount` (at least one). With only a net amount the VAT is added on top; with only a gross amount it is extracted. The rate is `vat_percent`, else `tax_rate_id`, else the supplier default, the category default and finally the settings default. `EXEMPT`, `REVERSE_CHARGE`, `OUT_OF_SCOPE` and `ZERO_RATED` force 0%. To book a VAT amount from a document as is, send `amounts_overridden: true` with `net_amount` and `vat_amount`. Amounts are rounded half-up to 2 decimals and returned as decimal strings.',
            '',
            '**Defaults.** `currency` is the reporting currency (`fx_rate` 1 when it matches). The supplier payment terms set `due_date` when you leave it empty. `mark_paid: true` records the full gross amount as paid.',
            '',
            '**Approval.** When an approval rule matches or the amount is above the approval threshold in the settings, a posted record goes to `PENDING_REVIEW` instead.',
            '',
            'Errors: `409` `period_closed` when the transaction date falls in a closed or locked period; `400` `category_kind_mismatch` or `subcategory_mismatch`; `404` for unknown references. Publishes `finance.income.created` or `finance.expense.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerRecordSchema)) dto: S.CreateLedgerRecordDto) {
        return this.records.create(ctx, dto);
    }

    @Patch('records/:id')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Update a record',
        description: [
            'Updates a ledger record; only the fields you send change and VAT is recalculated as on create.',
            '',
            '- Records synced from billing (invoices, payments, subscriptions) accept classification changes only, such as category, project or notes; other changes answer `409` `ledger_record_synced`.',
            '- Changing the amounts of a posted record that needs approval sends it back to `PENDING_REVIEW`.',
            '- Voided records answer `409` `ledger_record_voided`; a date in a closed period answers `409` `period_closed`.',
            '',
            'Records an audit event with before and after values.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerRecordSchema)) dto: S.UpdateLedgerRecordDto) {
        return this.records.update(ctx, id, dto);
    }

    @Post('records/:id/post')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Post a draft record',
        description: 'Posts a `DRAFT` record so it counts in reports, or sends it to `PENDING_REVIEW` when an approval rule or the approval threshold applies. Answers `409` `ledger_record_not_draft` for other statuses and `409` `period_closed` when its date falls in a closed period. Publishes `finance.record.posted` or `finance.record.approval_requested`. Returns the record.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    post(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.records.post(ctx, id);
    }

    @Post('records/:id/approve')
    @RequirePermission('finance.expenses.approve')
    @ApiOperation({
        summary: 'Approve a record in review',
        description: 'Approves the current approval step of a record in `PENDING_REVIEW`, with an optional `comment`. After the last step the record is `POSTED`. You cannot approve a record you created (`403` `approval_self_not_allowed`). Answers `409` `ledger_record_not_pending` for records that are not waiting for review. Returns the record.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PostLedgerRecordSchema)) dto: { comment?: string | null }) {
        return this.records.approve(ctx, id, dto.comment);
    }

    @Post('records/:id/reject')
    @RequirePermission('finance.expenses.approve')
    @ApiOperation({
        summary: 'Reject a record in review',
        description: 'Rejects a record in `PENDING_REVIEW` with a reason and returns it to `DRAFT` so it can be corrected and posted again. Answers `409` `ledger_record_not_pending` for records that are not waiting for review. Returns the record.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectSchema)) dto: { reason: string }) {
        return this.records.reject(ctx, id, dto.reason);
    }

    @Post('records/:id/void')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Void a record',
        description: 'Voids a record with a reason: it becomes `VOIDED`, its payment status `CANCELLED`, and it no longer counts in reports. The record is kept for audit. Records synced from invoices answer `409` `ledger_record_synced` (void the invoice in Billing instead); voided records answer `409` `ledger_record_voided`. Returns the record.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    void(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.VoidSchema)) dto: { reason: string }) {
        return this.records.void(ctx, id, dto.reason);
    }

    @Delete('records/:id')
    @RequireAnyPermission('finance.income.delete', 'finance.expenses.delete')
    @ApiOperation({
        summary: 'Move a draft record to the trash',
        description: 'Moves a `DRAFT` record to the trash, where it can be restored until the retention period ends. Posted records cannot be deleted (`409` `ledger_record_not_draft`): void them instead. Returns `id`, `trashed` and `purge_at`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.records.remove(ctx, id);
    }

    @Post('records/:id/settlements')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Record a settlement on a record',
        description: [
            'Records money moving against a posted record: a `PAYMENT` (default), `REFUND`, `WRITE_OFF` or `ADJUSTMENT`, in the record currency, on `settled_on`.',
            '',
            'The paid and remaining amounts and the payment status (`PARTIALLY_PAID`, `PAID`…) are recalculated. A payment larger than the remaining amount answers `400` `settlement_exceeds_balance`. Only `POSTED` records take settlements (`409` `ledger_record_not_posted`), and records synced from billing get theirs from Billing (`409` `ledger_record_synced`). Publishes `finance.record.payment_recorded`. Returns the record.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    settle(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CreateSettlementSchema)) dto: S.CreateSettlementDto) {
        return this.records.addSettlement(ctx, id, dto);
    }

    @Post('records/:id/attachments')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Attach an existing file to a record',
        description: 'Links a file already stored in Files to a record as an invoice, receipt, payment confirmation, contract or other document. Attaching the same file twice updates its kind and title. Answers `404` `document_not_found` for an unknown file. Returns the attachment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    attach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CreateAttachmentSchema)) dto: S.CreateAttachmentDto) {
        return this.records.addAttachment(ctx, id, dto);
    }

    @Post('records/:id/attachments/upload')
    @RequireAnyPermission(...UPDATE_ANY)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The file to upload (one file per request).' }, kind: { type: 'string', enum: ['INVOICE', 'RECEIPT', 'PAYMENT_CONFIRMATION', 'CONTRACT', 'EXPENSE_DOCUMENTATION', 'OTHER'], description: 'What the file is. Default: `RECEIPT`.' }, title: { type: 'string', maxLength: 200, description: 'Title shown in the attachment list. Default: the file name.' } } } })
    @ApiOperation({
        summary: 'Upload a file and attach it to a record',
        description: 'Uploads a receipt, invoice or other file as `multipart/form-data` (part `file`), stores it in Files and attaches it to the record. `kind` defaults to `RECEIPT`. Voided records answer `409` `ledger_record_voided`. Returns the attachment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    uploadAttachment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile, @Body(new ZodValidationPipe(S.UploadAttachmentSchema)) dto: S.UploadAttachmentDto) {
        return this.records.uploadAttachment(ctx, id, utf8Name(file), dto);
    }

    @Get('records/:id/attachments/:attachmentId/url')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'Get a download URL for an attachment',
        description: 'Returns a short-lived signed URL of an attachment with `expires_at`, `filename`, `mimetype` and `size_bytes`. Use `disposition=inline` to preview the file in a browser and `attachment` (default) to download it. Answers `404` `attachment_not_found` when the attachment is not on this record.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    @ApiParam({ name: 'attachmentId', description: 'ID of the attachment (UUID).' })
    attachmentUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.records.attachmentUrl(ctx, id, attachmentId, q.disposition ?? 'attachment');
    }

    @Delete('records/:id/attachments/:attachmentId')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Remove an attachment from a record',
        description: 'Removes an attachment from a record. The file itself stays in Files. Returns `{ "success": true }`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    @ApiParam({ name: 'attachmentId', description: 'ID of the attachment (UUID).' })
    detach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string) {
        return this.records.removeAttachment(ctx, id, attachmentId);
    }

    @Get('approvals')
    @RequireAnyPermission('finance.expenses.approve', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'List ledger items waiting for your approval',
        description: 'Returns the ledger items waiting for your decision: `records` (income and expense records in review that you may approve) and `claims` (submitted expense claims). Each list is empty when you lack the matching approve permission.',
    })
    async approvals(@CurrentOrg() ctx: OrgContext) {
        const [records, claims] = await Promise.all([ctx.can('finance.expenses.approve') ? this.records.pendingApprovals(ctx) : [], this.claims.pendingForApproval(ctx)]);
        return { records, claims };
    }
}

/** 09 settings, categories, payment methods and suppliers. */
@ApiTags('Ledger · Setup')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerSetupController {
    constructor(
        private readonly config: LedgerConfigService,
        private readonly suppliers: LedgerSuppliersService,
    ) { }

    @Get('settings')
    @RequireAnyPermission(...READ_ANY, 'finance.ledger_settings.manage')
    @ApiOperation({
        summary: 'Get ledger settings',
        description: 'Returns the ledger settings of your organization: reporting currency (`effective_reporting_currency` falls back to the organization currency), default tax rates and pricing mode, fiscal year start month, approval threshold, which billing items sync automatically, and the automation and AI switches. Settings are created with defaults on first use.',
    })
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.config.getSettings(ctx);
    }

    @Patch('settings')
    @RequirePermission('finance.ledger_settings.manage')
    @ApiOperation({
        summary: 'Update ledger settings',
        description: 'Updates the ledger settings; only the fields you send change. The approval threshold and import approval switch apply to records created afterwards. Records an audit event and publishes `finance.ledger_settings.updated`. Returns the settings.',
    })
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.UpdateLedgerSettingsSchema)) dto: S.UpdateLedgerSettingsDto) {
        return this.config.updateSettings(ctx, dto);
    }

    @Get('categories')
    @RequireAnyPermission(...READ_ANY, 'finance.categories.manage')
    @ApiOperation({
        summary: 'List income and expense categories',
        description: 'Returns the income and expense categories of your organization, sorted by kind, sort order and name, each with its parent, P&L line, VAT defaults and `_count` of records. Archived categories are left out unless `archived=true`. A default category tree is created on first use. Not paginated.',
    })
    categories(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerCategoryQuerySchema)) query: S.LedgerCategoryQuery) {
        return this.config.listCategories(ctx, query);
    }

    @Post('categories')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Create a category',
        description: 'Creates an income or expense category, or a subcategory under `parent_category_id`. Categories have at most two levels (`409` `category_depth`), and a subcategory has the same kind as its parent (`409` `category_kind_mismatch`). `default_tax_rate_id` and `default_vat_treatment` prefill the VAT of new records in the category; `pl_line` decides where expenses appear in the profit and loss report. Publishes `finance.category.created`.',
    })
    createCategory(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerCategorySchema)) dto: S.CreateLedgerCategoryDto) {
        return this.config.createCategory(ctx, dto);
    }

    @Patch('categories/:id')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Update a category',
        description: 'Updates a category; only the fields you send change. The kind cannot change. Moving it under a parent follows the same two-level rule (`409` `category_depth`, `category_cycle` or `category_kind_mismatch`). Existing records keep their category. Publishes `finance.category.updated`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the category (UUID).' })
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerCategorySchema)) dto: S.UpdateLedgerCategoryDto) {
        return this.config.updateCategory(ctx, id, dto);
    }

    @Post('categories/:id/archive')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Archive a category',
        description: 'Archives a category so it no longer appears in pickers. Records that use it keep it. Publishes `finance.category.archived`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the category (UUID).' })
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id, true);
    }

    @Post('categories/:id/restore')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Restore an archived category',
        description: 'Restores an archived category so it can be picked again. Publishes `finance.category.restored`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the category (UUID).' })
    restoreCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id, false);
    }

    @Get('payment-methods')
    @RequireAnyPermission(...READ_ANY, 'finance.categories.manage')
    @ApiOperation({
        summary: 'List payment methods',
        description: 'Returns the payment methods (bank accounts, cash boxes, cards…) records and settlements can use, with their opening balance and default flag. Archived methods are left out unless `archived=true`. Default methods are created on first use. Not paginated.',
    })
    @ApiQuery({ name: 'archived', required: false, description: 'Set to `true` to include archived payment methods.', schema: { type: 'string', enum: ['true', 'false'] } })
    paymentMethods(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listPaymentMethods(ctx, archived === 'true');
    }

    @Post('payment-methods')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Create a payment method',
        description: 'Creates a payment method. With `track_balance: true` its live balance (opening balance plus settlements since `opening_date`) appears in the cash position of the ledger dashboard. `is_default: true` clears the flag on the other methods. Publishes `finance.payment_method.created`.',
    })
    createPaymentMethod(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerPaymentMethodSchema)) dto: S.CreateLedgerPaymentMethodDto) {
        return this.config.createPaymentMethod(ctx, dto);
    }

    @Patch('payment-methods/:id')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Update a payment method',
        description: 'Updates a payment method; only the fields you send change. `is_default: true` clears the flag on the other methods. Records an audit event with the old name and opening balance.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment method (UUID).' })
    updatePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerPaymentMethodSchema)) dto: S.UpdateLedgerPaymentMethodDto) {
        return this.config.updatePaymentMethod(ctx, id, dto);
    }

    @Post('payment-methods/:id/archive')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Archive a payment method',
        description: 'Archives a payment method so it no longer appears in pickers or the cash position. Existing settlements keep it.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment method (UUID).' })
    archivePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.updatePaymentMethod(ctx, id, {}, true);
    }

    @Post('payment-methods/:id/restore')
    @RequirePermission('finance.categories.manage')
    @ApiOperation({
        summary: 'Restore an archived payment method',
        description: 'Restores an archived payment method so it can be used again.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment method (UUID).' })
    restorePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.updatePaymentMethod(ctx, id, {}, false);
    }

    @Get('suppliers')
    @RequirePermission('finance.expenses.read')
    @ApiOperation({
        summary: 'List suppliers',
        description: 'Returns a paginated list of suppliers: CRM companies of type vendor, or companies with a ledger supplier profile. Each includes its profile defaults (category, VAT, payment terms) and its expense spend this year. `category_id` filters by default category; `search` matches the company name. Bank details are never included here.',
    })
    listSuppliers(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.SupplierQuerySchema)) query: S.SupplierQuery) {
        return this.suppliers.findAll(ctx, query);
    }

    @Get('suppliers/:companyId')
    @RequirePermission('finance.expenses.read')
    @ApiOperation({
        summary: 'Get a supplier',
        description: 'Returns one supplier with its ledger profile, expense totals and spend per month over the last 365 days. Bank details are returned masked (IBAN shown by its last 4 characters) and only to callers who can update expenses. Answers `404` `supplier_not_found` when the company does not exist.',
    })
    @ApiParam({ name: 'companyId', description: 'ID of the supplier CRM company (UUID).' })
    supplier(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string) {
        return this.suppliers.findOne(ctx, companyId);
    }

    @Put('suppliers/:companyId/profile')
    @RequirePermission('finance.expenses.update')
    @ApiOperation({
        summary: 'Save supplier ledger defaults',
        description: 'Creates or replaces the ledger profile of a supplier: default expense category, tax rate, VAT treatment, pricing mode and payment terms used to prefill new expenses and imports, name aliases that match invoices to it, VAT number, bank details and notes. Bank details are stored encrypted and never returned in full. `404` `category_not_found` for an unknown or non-expense category.',
    })
    @ApiParam({ name: 'companyId', description: 'ID of the supplier CRM company (UUID).' })
    upsertSupplier(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string, @Body(ZBody(S.SupplierProfileSchema)) dto: S.SupplierProfileDto) {
        return this.suppliers.upsertProfile(ctx, companyId, dto);
    }
}

/** 09 recurring expenses and expense claims. */
@ApiTags('Ledger · Recurring & claims')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerRecurringController {
    constructor(
        private readonly recurring: RecurringExpensesService,
        private readonly claims: ExpenseClaimsService,
    ) { }

    @Get('recurring')
    @RequirePermission('finance.recurring_expenses.read')
    @ApiOperation({
        summary: 'List recurring expenses',
        description: 'Returns a paginated list of recurring expense templates (rent, software, subscriptions…) with category, company and next occurrence date. `status` takes one or more statuses, comma-separated; `search` matches the name and company name. The response adds `monthly_total`: the expected cost of active templates converted to a monthly amount. With a scoped grant you only see templates of your branches, customers or projects.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.RecurringQuerySchema)) query: S.RecurringQuery) {
        return this.recurring.findAll(ctx, query);
    }

    @Get('recurring/upcoming')
    @RequirePermission('finance.recurring_expenses.read')
    @ApiOperation({
        summary: 'List upcoming recurring expenses',
        description: 'Returns every expected occurrence of active recurring expenses in the next `days` days (default 30, from 1 to 366), sorted by date, each with template ID, name, date, expected gross amount, currency, company and category. Use it for cash planning; nothing is created.',
    })
    @ApiQuery({ name: 'days', required: false, description: 'Number of days ahead to include. Default: 30. Allowed: 1 to 366.', schema: { type: 'string' } })
    upcoming(@CurrentOrg() ctx: OrgContext, @Query('days') days?: string) {
        return this.recurring.upcoming(ctx, Math.min(366, Math.max(1, Number(days) || 30)));
    }

    @Get('recurring/:id')
    @RequirePermission('finance.recurring_expenses.read')
    @ApiOperation({
        summary: 'Get a recurring expense',
        description: 'Returns one recurring expense template with its category, company, project and payment method, the next 6 expected dates (`preview`) and the 24 most recent expense records it generated.',
    })
    @ApiParam({ name: 'id', description: 'ID of the recurring expense (UUID).' })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.recurring.findOne(ctx, id);
    }

    @Post('recurring')
    @RequirePermission('finance.recurring_expenses.manage')
    @ApiOperation({
        summary: 'Create a recurring expense',
        description: [
            'Creates a template for a cost that repeats, such as rent or a software licence. The expected gross amount is computed from `expected_net_amount` and the VAT rate.',
            '',
            'The schedule starts at `start_date` and repeats every `interval_count` × `interval` (default monthly), optionally on `day_of_month`, until `end_date`. With `auto_generate: true` a daily job creates a posted expense record on each occurrence; otherwise the template only feeds the upcoming list and reminders. Errors: `404` `reference_not_found`, `400` `subcategory_mismatch`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateRecurringExpenseSchema)) dto: S.CreateRecurringExpenseDto) {
        return this.recurring.create(ctx, dto);
    }

    @Patch('recurring/:id')
    @RequirePermission('finance.recurring_expenses.manage')
    @ApiOperation({
        summary: 'Update a recurring expense',
        description: 'Updates a recurring expense template; only the fields you send change. Changes apply to future occurrences only: records already generated are not touched. Ended templates answer `409` `recurring_expense_ended`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the recurring expense (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateRecurringExpenseSchema)) dto: S.UpdateRecurringExpenseDto) {
        return this.recurring.update(ctx, id, dto);
    }

    @Post('recurring/:id/:action')
    @RequirePermission('finance.recurring_expenses.manage')
    @ApiOperation({
        summary: 'Pause, resume, end or run a recurring expense',
        description: [
            'Changes the state of a recurring expense template:',
            '',
            '- `pause`: stops generating records until resumed.',
            '- `resume`: restarts it; occurrences missed while paused are skipped.',
            '- `end`: ends the template for good.',
            '- `generate-now`: creates the posted expense record of the next occurrence right away. Needs permission to create expenses (`403` `permission_denied`).',
            '',
            'Errors: `409` `recurring_expense_ended` or `recurring_expense_not_active` when the action does not fit the current status.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the recurring expense (UUID).' })
    @ApiParam({ name: 'action', description: 'What to do.', enum: ['pause', 'resume', 'end', 'generate-now'] })
    action(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        if (action === 'generate-now') {
            if (!ctx.can('finance.expenses.create')) throw new ForbiddenException({ message: 'You do not have permission to do this (finance.expenses.create)', code: 'permission_denied' });
            return this.recurring.generateNow(ctx, id);
        }
        const parsed = z.enum(['pause', 'resume', 'end']).parse(action);
        return this.recurring.setStatus(ctx, id, parsed);
    }

    @Get('claims')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    @ApiOperation({
        summary: 'List expense claims',
        description: 'Returns a paginated list of expense claims (out-of-pocket costs members ask to be reimbursed), newest first, with claimant, total and line count. Without `finance.expense_claims.read` you only see your own claims; `mine=true` limits the list to your own claims either way. `status` takes one or more statuses, comma-separated; `search` matches the number, title and claimant name.',
    })
    claimsList(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ClaimQuerySchema)) query: S.ClaimQuery) {
        return this.claims.findAll(ctx, query);
    }

    @Get('claims/:id')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    @ApiOperation({
        summary: 'Get an expense claim',
        description: "Returns one expense claim with its lines, receipts, approval steps and the expense record created when it was paid. Someone else's claim answers `404` `expense_claim_not_found` unless you hold `finance.expense_claims.read`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    claim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.findOne(ctx, id);
    }

    @Post('claims')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Create an expense claim',
        description: 'Creates an expense claim with one or more lines (date, description, merchant, gross amount, optional VAT and receipt). It gets a `CLM-…` number and starts as `DRAFT`; send `submit: true` to submit it for approval right away. To file a claim for another member, send `membership_id`; that needs approval rights (`403` `permission_denied`). `currency` defaults to the reporting currency.',
    })
    createClaim(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateExpenseClaimSchema)) dto: S.CreateExpenseClaimDto) {
        return this.claims.create(ctx, dto);
    }

    @Patch('claims/:id')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Update an expense claim',
        description: 'Updates a `DRAFT` or `REJECTED` expense claim; `lines`, when sent, replace all lines. Submitted, approved or paid claims answer `409` `expense_claim_locked`. Returns the claim.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    updateClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateExpenseClaimSchema)) dto: S.UpdateExpenseClaimDto) {
        return this.claims.update(ctx, id, dto);
    }

    @Post('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The receipt file to upload (one file per request).' } } } })
    @ApiOperation({
        summary: 'Upload the receipt of a claim line',
        description: 'Uploads a receipt file as `multipart/form-data` (part `file`), stores it in Files and links it to one line of a `DRAFT` or `REJECTED` claim, replacing an earlier receipt. Answers `409` `expense_claim_locked` for other statuses and `404` `expense_claim_line_not_found` for an unknown line.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    @ApiParam({ name: 'lineId', description: 'ID of the claim line (UUID).' })
    uploadReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @UploadedFile() file: IncomingFile) {
        return this.claims.uploadReceipt(ctx, id, lineId, utf8Name(file));
    }

    @Put('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Link a stored file as a claim line receipt',
        description: 'Links a file already stored in Files as the receipt of one line of a `DRAFT` or `REJECTED` claim. Answers `404` `document_not_found` or `expense_claim_line_not_found` for unknown IDs and `409` `expense_claim_locked` for locked claims.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    @ApiParam({ name: 'lineId', description: 'ID of the claim line (UUID).' })
    setReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @Body(ZBody(S.ClaimReceiptSchema)) dto: S.ClaimReceiptDto) {
        return this.claims.setReceipt(ctx, id, lineId, dto.document_id);
    }

    @Delete('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Remove the receipt of a claim line',
        description: 'Unlinks the receipt from one line of a `DRAFT` or `REJECTED` claim. The file itself stays in Files.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    @ApiParam({ name: 'lineId', description: 'ID of the claim line (UUID).' })
    removeReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string) {
        return this.claims.removeReceipt(ctx, id, lineId);
    }

    @Get('claims/:id/lines/:lineId/receipt/url')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    @ApiOperation({
        summary: 'Get a download URL for a claim receipt',
        description: 'Returns a short-lived signed URL of the receipt of a claim line, with `expires_at`, `filename`, `mimetype` and `size_bytes`. Use `disposition=inline` to preview it and `attachment` (default) to download it. Answers `404` `receipt_not_found` when the line has no receipt.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    @ApiParam({ name: 'lineId', description: 'ID of the claim line (UUID).' })
    receiptUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.claims.receiptUrl(ctx, id, lineId, q.disposition ?? 'attachment');
    }

    @Post('claims/:id/submit')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Submit an expense claim',
        description: 'Submits a `DRAFT` or `REJECTED` claim for approval: it becomes `SUBMITTED` and approvers find it in their approvals list. Answers `409` `expense_claim_locked` for other statuses. Returns the claim.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.submit(ctx, id);
    }

    @Post('claims/:id/approve')
    @RequirePermission('finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Approve an expense claim',
        description: 'Approves the current approval step of a `SUBMITTED` claim. After the last step it becomes `APPROVED`; when the claimant has an employee profile, an approved reimbursement payroll entry is created for the total. You cannot decide your own claim (`403` `approval_self_not_allowed`). Answers `409` `expense_claim_not_submitted` otherwise. Publishes `finance.expense_claim.approved`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    approveClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.decide(ctx, id, true);
    }

    @Post('claims/:id/reject')
    @RequirePermission('finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Reject an expense claim',
        description: 'Rejects a `SUBMITTED` claim with a reason; it becomes `REJECTED` and the claimant can correct and resubmit it. You cannot decide your own claim (`403` `approval_self_not_allowed`). Answers `409` `expense_claim_not_submitted` otherwise. Publishes `finance.expense_claim.rejected`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    rejectClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectSchema)) dto: { reason: string }) {
        return this.claims.decide(ctx, id, false, dto.reason);
    }

    @Post('claims/:id/pay')
    @RequirePermission('finance.expense_claims.approve')
    @ApiOperation({
        summary: 'Pay an approved expense claim',
        description: [
            'Marks an `APPROVED` claim as reimbursed. This creates a posted, fully paid expense record for the claim total (with the claim VAT, line items and receipts attached), dated `paid_on` (default today) and booked on `payment_method_id`. The record skips approval, because the claim was already approved.',
            '',
            "When all lines share a category or project, the record gets it; otherwise it goes to the reimbursements category. The claimant's payroll entry, if any, is posted. The claim becomes `PAID`. Answers `409` `expense_claim_not_approved` otherwise. Publishes `finance.expense_claim.paid`.",
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the expense claim (UUID).' })
    pay(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PayClaimSchema)) dto: z.infer<typeof S.PayClaimSchema>) {
        return this.claims.pay(ctx, id, dto);
    }
}

/** 09 budgets, periods, VAT returns, insights and reports. */
@ApiTags('Ledger · Reports & planning')
@ApiBearerAuth()
@Controller('ledger')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerReportsController {
    constructor(
        private readonly planning: LedgerPlanningService,
        private readonly reports: LedgerReportsService,
    ) { }

    @Get('dashboard')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'Get the ledger dashboard',
        description: [
            'Returns the income and expense overview for the range `from`–`to` (default: 1 January of this year to today) in the reporting currency.',
            '',
            'The response holds `totals` (income, expenses, net profit, margin, VAT collected and paid, payroll, recurring and operating expenses), `receivables` and `payables` (open and overdue amounts), `pending_review` count, monthly `trend`, the top 10 income and expense categories, `cash_position` per tracked payment method, `upcoming_expenses` from recurring templates in the next 30 days, and `can` flags telling which figures you may see.',
            '',
            '`basis` is `ACCRUAL` (default: by transaction date, net amounts) or `CASH` (by settlement date). Only posted records count, in the record types you can read. Amounts are numbers rounded to 2 decimals; records in other currencies are converted with their `fx_rate` when set.',
        ].join('\n'),
    })
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.dashboard(ctx, q);
    }

    @Get('reports/profit-loss')
    @RequirePermission('finance.profit_loss.read')
    @ApiOperation({
        summary: 'Get the profit and loss report',
        description: 'Returns the profit and loss statement for the range (default: this year to date) in the reporting currency: revenue and each expense P&L line with its categories, total expenses, net operating result and margin. `compare=previous_period` or `previous_year` adds a `comparison` over the matching earlier range (`compare_range`). `basis` is `ACCRUAL` (default) or `CASH`. Filters `branch_id`, `project_id`, `company_id`, `category_id` and `department_id` narrow the records. Only posted records count.',
    })
    async profitLoss(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.profitLoss(ctx, q);
    }

    @Get('reports/vat')
    @RequirePermission('finance.vat.read')
    @ApiOperation({
        summary: 'Get the VAT report',
        description: 'Returns VAT collected on income, VAT paid on expenses and net VAT for the range (default: this year to date), plus `groups` with the net amounts and VAT per `group_by`: `rate` (default), `category`, `counterparty` or `month`. Also lists the 12 most recent VAT returns. `basis` is `ACCRUAL` (default) or `CASH`. Only posted records count.',
    })
    vat(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.vat(ctx, q);
    }

    @Get('reports/cash-flow')
    @RequirePermission('finance.income.read', 'finance.expenses.read')
    @ApiOperation({
        summary: 'Get the cash flow report',
        description: 'Returns money in, money out and net per month for the range (default: this year to date), on cash basis: gross amounts by settlement date, in the reporting currency. Only posted records count.',
    })
    cashFlow(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.cashFlow(ctx, q);
    }

    @Get('reports/aging/:type')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'Get the aging report',
        description: 'Returns the posted records of one type that still have an amount remaining, oldest due date first, with days overdue and bucket, plus totals per bucket: `current`, `d1_30`, `d31_60`, `d61_90` and `d90_plus`. The due date (else the transaction date) decides the bucket. Use `income` for receivables and `expense` for payables.',
    })
    @ApiParam({ name: 'type', description: 'Record type to age (case-insensitive).', enum: ['income', 'expense'] })
    aging(@CurrentOrg() ctx: OrgContext, @Param('type') type: string) {
        return this.reports.aging(ctx, z.nativeEnum(LedgerRecordType).parse(type.toUpperCase()));
    }

    @Get('profitability')
    @RequirePermission('finance.profitability.read')
    @ApiOperation({
        summary: 'Get profitability by project or customer',
        description: [
            'Returns revenue, costs and margin per project (`scope=PROJECT`, default) or per customer (`scope=CUSTOMER`) for the range (default: this year to date), sorted by gross profit.',
            '',
            'Each item has revenue (posted income, net), payments received and outstanding, direct expenses (posted expenses, net), employee costs and hours from approved time entries (duration × cost rate), total cost, gross profit and margin. `totals` adds them up. Amounts are numbers in the reporting currency, on accrual basis.',
        ].join('\n'),
    })
    profitability(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ProfitabilityQuerySchema)) q: S.ProfitabilityQuery) {
        return this.reports.profitability(ctx, q);
    }

    @Get('budgets')
    @RequirePermission('finance.budgets.read')
    @ApiOperation({
        summary: 'List budgets',
        description: 'Returns the budgets of your organization, newest fiscal year first, each with `planned_total`, `actual_total` (posted expense net amounts in its categories, projects or departments), `used_percent` and the number of budget subjects. Filter by `year` and `status`. Budgets in the trash are left out. With organization-wide `finance.budgets.read` you see every budget; with a project scope you see only project budgets that plan one of your projects, with only those projects\' lines and actuals; branch or customer scopes see no budgets.',
    })
    budgets(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.BudgetQuerySchema)) q: z.infer<typeof S.BudgetQuerySchema>) {
        return this.planning.listBudgets(ctx, q.year, q.status);
    }

    @Get('budgets/:id')
    @RequirePermission('finance.budgets.read')
    @ApiOperation({
        summary: 'Get a budget',
        description: 'Returns one budget with its lines and `subjects`: for each category, project or department, the planned and actual amounts per fiscal month and in total, and an `over_warn` flag when the actual amount passes the warning percentage. A budget outside your scope or in the trash answers `404` `budget_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    budget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.getBudget(ctx, id);
    }

    @Post('budgets')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Create a budget',
        description: 'Creates a yearly expense budget with planned amounts per month for categories, projects or departments (`scope`). Each line names a subject that matches the budget scope, and a subject has one amount per month (`409` `budget_line_subject` or `budget_line_duplicate`). Names are unique per fiscal year: `409` `budget_conflict`, or `409` `budget_in_trash` when a trashed budget holds the name. `warn_percent` sets the usage at which a subject is flagged. With a project-scoped `finance.budgets.manage` you can only create project budgets for your own projects (`403` `out_of_scope`).',
    })
    createBudget(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateBudgetSchema)) dto: S.CreateBudgetDto) {
        return this.planning.createBudget(ctx, dto);
    }

    @Patch('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Update a budget',
        description: 'Updates a budget; only the fields you send change. `lines`, when sent, replace all existing lines. Same validation and name rules as on create. With a project-scoped `finance.budgets.manage` you can only change project budgets whose lines are all your projects (`403` `out_of_scope`).',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    updateBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateBudgetSchema)) dto: S.UpdateBudgetDto) {
        return this.planning.updateBudget(ctx, id, dto);
    }

    @Delete('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    @ApiOperation({
        summary: 'Move a budget to the trash',
        description: 'Moves a budget to the trash, where it can be restored until the retention period ends. With a project-scoped `finance.budgets.manage` only project budgets whose lines are all your projects (`403` `out_of_scope`). Returns `id`, `trashed` and `purge_at`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the budget (UUID).' })
    deleteBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.deleteBudget(ctx, id);
    }

    @Get('periods')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'List financial periods',
        description: 'Returns the financial periods (months, quarters, years or custom ranges) of your organization, newest first, with their status (`OPEN`, `CLOSED` or `LOCKED`), who closed them and `_count` of records. Filter by `year`, `type` and `status`. Not paginated.',
    })
    periods(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.PeriodQuerySchema)) q: z.infer<typeof S.PeriodQuerySchema>) {
        return this.planning.listPeriods(ctx, q);
    }

    @Get('periods/:id')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'Get a financial period',
        description: 'Returns one period with its VAT returns and a `summary` of its figures on the chosen basis: the final summary stored when the period was closed or locked, else live figures. Answers `404` `period_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the period (UUID).' })
    @ApiQuery({ name: 'basis', required: false, description: 'Reporting basis of the summary. Default: `ACCRUAL`.', schema: { type: 'string', enum: ['ACCRUAL', 'CASH'] } })
    period(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query('basis') basis?: string) {
        return this.planning.getPeriod(ctx, id, basis === 'CASH' ? LedgerReportBasis.CASH : LedgerReportBasis.ACCRUAL);
    }

    @Post('periods')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Create a financial period',
        description: 'Creates a financial period between `start_date` and `end_date` and links the records dated in it. Answers `409` `period_dates` when the end is before the start and `409` `period_conflict` when the same period already exists.',
    })
    createPeriod(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreatePeriodSchema)) dto: z.infer<typeof S.CreatePeriodSchema>) {
        return this.planning.createPeriod(ctx, dto);
    }

    @Post('periods/generate')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Generate the periods of a fiscal year',
        description: 'Creates the month (default), quarter or year periods of a fiscal year, starting at the fiscal year start month in the ledger settings. Periods that already exist are skipped. Returns `{ "created": n }`.',
    })
    generatePeriods(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.GeneratePeriodsSchema)) dto: z.infer<typeof S.GeneratePeriodsSchema>) {
        return this.planning.generatePeriods(ctx, dto);
    }

    @Post('periods/:id/:action')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({
        summary: 'Close, reopen or lock a financial period',
        description: [
            'Changes the status of a financial period:',
            '',
            '- `close`: an `OPEN` period becomes `CLOSED`. Records dated in it can no longer be created or changed. Refused while records in it wait for review (`409` `period_pending_records`) or when it is not open (`409` `period_not_open`).',
            '- `reopen`: a `CLOSED` period becomes `OPEN` again (`409` `period_not_closed` otherwise).',
            '- `lock`: the period is locked for good and cannot be reopened (`409` `period_locked` when already locked).',
            '',
            'Closing and locking store the final accrual and cash summaries of the period.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the period (UUID).' })
    @ApiParam({ name: 'action', description: 'Status change to make.', enum: ['close', 'reopen', 'lock'] })
    periodAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.planning.setPeriodStatus(ctx, id, z.enum(['close', 'reopen', 'lock']).parse(action));
    }

    @Post('vat-returns')
    @RequirePermission('finance.vat.manage')
    @ApiOperation({
        summary: 'Prepare a VAT return',
        description: 'Prepares the draft VAT return of a closed or locked period on the chosen `basis` (default `ACCRUAL`), with VAT collected, VAT paid and net VAT from the VAT report. Calling it again refreshes the draft amounts. An open period answers `409` `period_not_closed`; a return that is already filed or paid answers `409` `vat_return_filed` and keeps its amounts unchanged. Publishes `finance.vat_return.prepared`.',
    })
    createVatReturn(@CurrentOrg() ctx: OrgContext, @Body(ZBody(z.object({ period_id: z.string().uuid().describe('Closed or locked financial period to prepare the return for.'), basis: z.nativeEnum(LedgerReportBasis).optional().describe('Reporting basis of the return. Default: `ACCRUAL`.') }))) dto: { period_id: string; basis?: LedgerReportBasis }) {
        return this.planning.createVatReturn(ctx, dto.period_id, dto.basis);
    }

    @Post('vat-returns/:id/:action')
    @RequirePermission('finance.vat.manage')
    @ApiOperation({
        summary: 'Mark a VAT return as filed or paid',
        description: 'Records the filing (`file`) of a draft VAT return, with an optional authority reference, a confirmation file from Files and notes, or the payment (`paid`) of a filed return. Errors: `409` `vat_return_filed` when filing a return that is not a draft, `409` `vat_return_not_filed` when paying a return that is not filed. Publishes `finance.vat_return.filed` or `finance.vat_return.paid`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the VAT return (UUID).' })
    @ApiParam({ name: 'action', description: 'Step to record.', enum: ['file', 'paid'] })
    vatReturnAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Body(ZBody(z.object({ authority_reference: z.string().max(120).nullable().optional().describe('Only for `file`: reference or receipt number given by the tax authority.'), document_id: z.string().uuid().nullable().optional().describe('Only for `file`: ID of the filing confirmation stored in Files.'), notes: z.string().max(2000).nullable().optional().describe('Only for `file`: notes about the filing. Default: the existing notes.') }))) dto: { authority_reference?: string | null; document_id?: string | null; notes?: string | null }) {
        return this.planning.updateVatReturn(ctx, id, z.enum(['file', 'paid']).parse(action), dto);
    }

    @Get('insights')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({
        summary: 'List ledger insights',
        description: 'Returns a paginated list of ledger insights (unusual expenses, suspected duplicates, budget alerts, category suggestions…), newest first, with the record they refer to. Only `OPEN` insights are returned unless you set `status`; `kind` filters by kind. Insights about records you cannot read are left out.',
    })
    insights(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.InsightQuerySchema)) q: S.InsightQuery) {
        return this.planning.listInsights(ctx, q);
    }

    @Post('insights/detect')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Detect ledger insights',
        description: 'Scans expenses of the last 180 days for unusual amounts and suspected duplicates and checks budgets for overruns, creating new insights (never twice for the same record or budget). Runs only when AI or duplicate detection is enabled in the ledger settings; otherwise nothing is created. Returns `{ "created": n }`.',
    })
    detect(@CurrentOrg() ctx: OrgContext) {
        return this.planning.detectInsights(ctx);
    }

    @Post('insights/:id/:action')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({
        summary: 'Accept or dismiss an insight',
        description: 'Resolves an insight as `ACCEPTED` or `DISMISSED`. Accepting a category suggestion also sets the suggested category on its record. Resolving an insight about a record needs permission to update that record type. Answers `404` `insight_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the insight (UUID).' })
    @ApiParam({ name: 'action', description: 'How to resolve the insight.', enum: ['accept', 'dismiss'] })
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.planning.resolveInsight(ctx, id, z.enum(['accept', 'dismiss']).parse(action) === 'accept');
    }
}
