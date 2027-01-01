import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { LedgerRecordsService } from '../services/ledger-records.service';
import { LedgerReportsService } from '../services/ledger-reports.service';
import { ExpenseClaimsService } from '../services/expense-claims.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { LEDGER_CREATE_ANY, LEDGER_READ_ANY, LEDGER_UPDATE_ANY } from '../ledger.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/ledger.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { withUtf8Name } from '@/shared/utils/files/upload-filename.utils';
import { z } from 'zod';
import { isoDate } from '@/shared/utils/dates/date.utils';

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
    @RequireAnyPermission(...LEDGER_READ_ANY)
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
            rows.map((r) => [r.number, r.type, r.status, isoDate(r.transaction_date), r.description, r.category_path_snapshot ?? r.category?.name, r.counterparty_name ?? r.company?.name, r.reference_number, r.currency, r.net_amount.toString(), r.vat_percent.toString(), r.vat_amount.toString(), r.gross_amount.toString(), r.amount_paid.toString(), r.amount_remaining.toString(), r.payment_status]),
        );
    }

    @Get('records/:id')
    @RequireAnyPermission(...LEDGER_READ_ANY)
    @ApiOperation({
        summary: 'Get a record',
        description: 'Returns one ledger record with its category, company, project, settlements (payments, refunds, write-offs), attachments with their file details, line items, approval steps and the last 100 audit events (`history`). `can_edit_amounts` is `false` for records synced from billing, whose amounts follow the invoice. Records you cannot read answer `404` `ledger_record_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID) or its number, e.g. `EXP-2026-0042`.' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.records.findOne(ctx, id);
    }

    @Post('records')
    @RequireAnyPermission(...LEDGER_CREATE_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
    @ApiOperation({
        summary: 'Attach an existing file to a record',
        description: 'Links a file already stored in Files to a record as an invoice, receipt, payment confirmation, contract or other document. Attaching the same file twice updates its kind and title. Answers `404` `document_not_found` for an unknown file. Returns the attachment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    attach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CreateAttachmentSchema)) dto: S.CreateAttachmentDto) {
        return this.records.addAttachment(ctx, id, dto);
    }

    @Post('records/:id/attachments/upload')
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The file to upload (one file per request).' }, kind: { type: 'string', enum: ['INVOICE', 'RECEIPT', 'PAYMENT_CONFIRMATION', 'CONTRACT', 'EXPENSE_DOCUMENTATION', 'OTHER'], description: 'What the file is. Default: `RECEIPT`.' }, title: { type: 'string', maxLength: 200, description: 'Title shown in the attachment list. Default: the file name.' } } } })
    @ApiOperation({
        summary: 'Upload a file and attach it to a record',
        description: 'Uploads a receipt, invoice or other file as `multipart/form-data` (part `file`), stores it in Files and attaches it to the record. `kind` defaults to `RECEIPT`. Voided records answer `409` `ledger_record_voided`. Returns the attachment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the record (UUID).' })
    uploadAttachment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile, @Body(new ZodValidationPipe(S.UploadAttachmentSchema)) dto: S.UploadAttachmentDto) {
        return this.records.uploadAttachment(ctx, id, withUtf8Name(file), dto);
    }

    @Get('records/:id/attachments/:attachmentId/url')
    @RequireAnyPermission(...LEDGER_READ_ANY)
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
    @RequireAnyPermission(...LEDGER_UPDATE_ANY)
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
