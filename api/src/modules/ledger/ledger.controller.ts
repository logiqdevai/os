import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({ summary: 'List income and expense records (types limited to the caller\'s read keys)' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerRecordQuerySchema)) query: S.LedgerRecordQuery) {
        return this.records.findAll(ctx, query);
    }

    @Get('records/export')
    @RequireAnyPermission('finance.income.export', 'finance.expenses.export')
    @Header('Content-Type', 'text/csv; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="ledger.csv"')
    @ApiOperation({ summary: 'Export records as CSV (filters as the list)' })
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerRecordQuerySchema)) query: S.LedgerRecordQuery) {
        const rows = await this.records.exportRows(ctx, query);
        return this.reports.toCsv(
            ['Number', 'Type', 'Status', 'Date', 'Description', 'Category', 'Counterparty', 'Reference', 'Currency', 'Net', 'VAT %', 'VAT', 'Gross', 'Paid', 'Remaining', 'Payment status'],
            rows.map((r) => [r.number, r.type, r.status, r.transaction_date.toISOString().slice(0, 10), r.description, r.category_path_snapshot ?? r.category?.name, r.counterparty_name ?? r.company?.name, r.reference_number, r.currency, r.net_amount.toString(), r.vat_percent.toString(), r.vat_amount.toString(), r.gross_amount.toString(), r.amount_paid.toString(), r.amount_remaining.toString(), r.payment_status]),
        );
    }

    @Get('records/:id')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({ summary: 'Get a record (id or number) with settlements, attachments, approvals and history' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.records.findOne(ctx, id);
    }

    @Post('records')
    @RequireAnyPermission(...CREATE_ANY)
    @ApiOperation({ summary: 'Create an income or expense record (VAT computed; may go to review)' })
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerRecordSchema)) dto: S.CreateLedgerRecordDto) {
        return this.records.create(ctx, dto);
    }

    @Patch('records/:id')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Update a record (synced income: classification only)' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerRecordSchema)) dto: S.UpdateLedgerRecordDto) {
        return this.records.update(ctx, id, dto);
    }

    @Post('records/:id/post')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Post a draft (or submit it for approval)' })
    post(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.records.post(ctx, id);
    }

    @Post('records/:id/approve')
    @RequirePermission('finance.expenses.approve')
    @ApiOperation({ summary: 'Approve a record waiting for review (never your own)' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PostLedgerRecordSchema)) dto: { comment?: string | null }) {
        return this.records.approve(ctx, id, dto.comment);
    }

    @Post('records/:id/reject')
    @RequirePermission('finance.expenses.approve')
    @ApiOperation({ summary: 'Reject a record back to draft' })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectSchema)) dto: { reason: string }) {
        return this.records.reject(ctx, id, dto.reason);
    }

    @Post('records/:id/void')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Void a record (kept for audit)' })
    void(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.VoidSchema)) dto: { reason: string }) {
        return this.records.void(ctx, id, dto.reason);
    }

    @Delete('records/:id')
    @RequireAnyPermission('finance.income.delete', 'finance.expenses.delete')
    @ApiOperation({ summary: 'Delete a draft record (soft delete)' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.records.remove(ctx, id);
    }

    @Post('records/:id/settlements')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Record a payment, refund or write-off against a record' })
    settle(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CreateSettlementSchema)) dto: S.CreateSettlementDto) {
        return this.records.addSettlement(ctx, id, dto);
    }

    @Post('records/:id/attachments')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Attach a document (17) to a record' })
    attach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CreateAttachmentSchema)) dto: S.CreateAttachmentDto) {
        return this.records.addAttachment(ctx, id, dto);
    }

    @Post('records/:id/attachments/upload')
    @RequireAnyPermission(...UPDATE_ANY)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' }, kind: { type: 'string', description: 'LedgerAttachmentKind (default RECEIPT)' }, title: { type: 'string' } } } })
    @ApiOperation({ summary: 'Upload a receipt / invoice file (multipart "file") and attach it to the record; stored as a Document (17)' })
    uploadAttachment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile, @Body(new ZodValidationPipe(S.UploadAttachmentSchema)) dto: S.UploadAttachmentDto) {
        return this.records.uploadAttachment(ctx, id, utf8Name(file), dto);
    }

    @Get('records/:id/attachments/:attachmentId/url')
    @RequireAnyPermission(...READ_ANY)
    @ApiOperation({ summary: 'Short-lived signed URL of an attachment (disposition inline for previews, attachment for downloads)' })
    attachmentUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.records.attachmentUrl(ctx, id, attachmentId, q.disposition ?? 'attachment');
    }

    @Delete('records/:id/attachments/:attachmentId')
    @RequireAnyPermission(...UPDATE_ANY)
    @ApiOperation({ summary: 'Remove an attachment' })
    detach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string) {
        return this.records.removeAttachment(ctx, id, attachmentId);
    }

    @Get('approvals')
    @RequireAnyPermission('finance.expenses.approve', 'finance.expense_claims.approve')
    @ApiOperation({ summary: 'Items waiting for the caller\'s approval (records and expense claims)' })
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
    @ApiOperation({ summary: 'Ledger settings (VAT defaults, approval threshold, automation)' })
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.config.getSettings(ctx);
    }

    @Patch('settings')
    @RequirePermission('finance.ledger_settings.manage')
    @ApiOperation({ summary: 'Update ledger settings' })
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.UpdateLedgerSettingsSchema)) dto: S.UpdateLedgerSettingsDto) {
        return this.config.updateSettings(ctx, dto);
    }

    @Get('categories')
    @RequireAnyPermission(...READ_ANY, 'finance.categories.manage')
    @ApiOperation({ summary: 'Income and expense categories (default tree created on first use)' })
    categories(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.LedgerCategoryQuerySchema)) query: S.LedgerCategoryQuery) {
        return this.config.listCategories(ctx, query);
    }

    @ApiOperation({ summary: 'Create an income or expense category (two levels at most)' })
    @Post('categories')
    @RequirePermission('finance.categories.manage')
    createCategory(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerCategorySchema)) dto: S.CreateLedgerCategoryDto) {
        return this.config.createCategory(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a category' })
    @Patch('categories/:id')
    @RequirePermission('finance.categories.manage')
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerCategorySchema)) dto: S.UpdateLedgerCategoryDto) {
        return this.config.updateCategory(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Archive a category' })
    @Post('categories/:id/archive')
    @RequirePermission('finance.categories.manage')
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id, true);
    }

    @ApiOperation({ summary: 'Restore an archived category' })
    @Post('categories/:id/restore')
    @RequirePermission('finance.categories.manage')
    restoreCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id, false);
    }

    @ApiOperation({ summary: 'List payment methods (archived=true includes archived; defaults created on first use)' })
    @Get('payment-methods')
    @RequireAnyPermission(...READ_ANY, 'finance.categories.manage')
    paymentMethods(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listPaymentMethods(ctx, archived === 'true');
    }

    @ApiOperation({ summary: 'Create a payment method' })
    @Post('payment-methods')
    @RequirePermission('finance.categories.manage')
    createPaymentMethod(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateLedgerPaymentMethodSchema)) dto: S.CreateLedgerPaymentMethodDto) {
        return this.config.createPaymentMethod(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a payment method' })
    @Patch('payment-methods/:id')
    @RequirePermission('finance.categories.manage')
    updatePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateLedgerPaymentMethodSchema)) dto: S.UpdateLedgerPaymentMethodDto) {
        return this.config.updatePaymentMethod(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Archive a payment method' })
    @Post('payment-methods/:id/archive')
    @RequirePermission('finance.categories.manage')
    archivePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.updatePaymentMethod(ctx, id, {}, true);
    }

    @ApiOperation({ summary: 'Restore an archived payment method' })
    @Post('payment-methods/:id/restore')
    @RequirePermission('finance.categories.manage')
    restorePaymentMethod(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.updatePaymentMethod(ctx, id, {}, false);
    }

    @Get('suppliers')
    @RequirePermission('finance.expenses.read')
    @ApiOperation({ summary: 'Suppliers (CRM vendors) with ledger defaults and spend' })
    listSuppliers(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.SupplierQuerySchema)) query: S.SupplierQuery) {
        return this.suppliers.findAll(ctx, query);
    }

    @ApiOperation({ summary: 'Get a supplier with ledger defaults (bank details only with finance.expenses.update)' })
    @Get('suppliers/:companyId')
    @RequirePermission('finance.expenses.read')
    supplier(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string) {
        return this.suppliers.findOne(ctx, companyId);
    }

    @Put('suppliers/:companyId/profile')
    @RequirePermission('finance.expenses.update')
    @ApiOperation({ summary: 'Set supplier ledger defaults (category, VAT, terms, bank details)' })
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

    @ApiOperation({ summary: 'List recurring expenses (status, search)' })
    @Get('recurring')
    @RequirePermission('finance.recurring_expenses.read')
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.RecurringQuerySchema)) query: S.RecurringQuery) {
        return this.recurring.findAll(ctx, query);
    }

    @ApiOperation({ summary: 'Upcoming occurrences of active recurring expenses (days=30, max 366)' })
    @Get('recurring/upcoming')
    @RequirePermission('finance.recurring_expenses.read')
    upcoming(@CurrentOrg() ctx: OrgContext, @Query('days') days?: string) {
        return this.recurring.upcoming(ctx, Math.min(366, Math.max(1, Number(days) || 30)));
    }

    @ApiOperation({ summary: 'Get a recurring expense with its generated records and next occurrences' })
    @Get('recurring/:id')
    @RequirePermission('finance.recurring_expenses.read')
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.recurring.findOne(ctx, id);
    }

    @ApiOperation({ summary: 'Create a recurring expense' })
    @Post('recurring')
    @RequirePermission('finance.recurring_expenses.manage')
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateRecurringExpenseSchema)) dto: S.CreateRecurringExpenseDto) {
        return this.recurring.create(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a recurring expense' })
    @Patch('recurring/:id')
    @RequirePermission('finance.recurring_expenses.manage')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateRecurringExpenseSchema)) dto: S.UpdateRecurringExpenseDto) {
        return this.recurring.update(ctx, id, dto);
    }

    @Post('recurring/:id/:action')
    @RequirePermission('finance.recurring_expenses.manage')
    @ApiOperation({ summary: 'pause | resume | end | generate-now' })
    action(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        if (action === 'generate-now') {
            if (!ctx.can('finance.expenses.create')) throw new ForbiddenException({ message: 'You do not have permission to do this (finance.expenses.create)', code: 'permission_denied' });
            return this.recurring.generateNow(ctx, id);
        }
        const parsed = z.enum(['pause', 'resume', 'end']).parse(action);
        return this.recurring.setStatus(ctx, id, parsed);
    }

    @ApiOperation({ summary: 'List expense claims (status, search, mine; own only without finance.expense_claims.read)' })
    @Get('claims')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    claimsList(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ClaimQuerySchema)) query: S.ClaimQuery) {
        return this.claims.findAll(ctx, query);
    }

    @ApiOperation({ summary: 'Get an expense claim with lines, receipts and approvals' })
    @Get('claims/:id')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    claim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.findOne(ctx, id);
    }

    @ApiOperation({ summary: 'Create an expense claim (for another member only with approval rights)' })
    @Post('claims')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    createClaim(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateExpenseClaimSchema)) dto: S.CreateExpenseClaimDto) {
        return this.claims.create(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a draft or rejected expense claim (lines are replaced)' })
    @Patch('claims/:id')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    updateClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateExpenseClaimSchema)) dto: S.UpdateExpenseClaimDto) {
        return this.claims.update(ctx, id, dto);
    }

    @Post('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } })
    @ApiOperation({ summary: 'Upload the receipt of a claim line (multipart "file"; draft or rejected claims); stored as a Document (17)' })
    uploadReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @UploadedFile() file: IncomingFile) {
        return this.claims.uploadReceipt(ctx, id, lineId, utf8Name(file));
    }

    @Put('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({ summary: 'Link an existing document (17) as the receipt of a claim line' })
    setReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @Body(ZBody(S.ClaimReceiptSchema)) dto: S.ClaimReceiptDto) {
        return this.claims.setReceipt(ctx, id, lineId, dto.document_id);
    }

    @Delete('claims/:id/lines/:lineId/receipt')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    @ApiOperation({ summary: 'Remove the receipt of a claim line (the file stays in Files)' })
    removeReceipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string) {
        return this.claims.removeReceipt(ctx, id, lineId);
    }

    @Get('claims/:id/lines/:lineId/receipt/url')
    @RequireAnyPermission('finance.expense_claims.read', 'finance.expense_claims.read_own')
    @ApiOperation({ summary: 'Short-lived signed URL of a claim line receipt (disposition inline for previews, attachment for downloads)' })
    receiptUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.claims.receiptUrl(ctx, id, lineId, q.disposition ?? 'attachment');
    }

    @ApiOperation({ summary: 'Submit an expense claim for approval' })
    @Post('claims/:id/submit')
    @RequireAnyPermission('finance.expense_claims.create_own', 'finance.expense_claims.approve')
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.submit(ctx, id);
    }

    @ApiOperation({ summary: 'Approve a submitted expense claim (never your own)' })
    @Post('claims/:id/approve')
    @RequirePermission('finance.expense_claims.approve')
    approveClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.claims.decide(ctx, id, true);
    }

    @ApiOperation({ summary: 'Reject a submitted expense claim with a reason' })
    @Post('claims/:id/reject')
    @RequirePermission('finance.expense_claims.approve')
    rejectClaim(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectSchema)) dto: { reason: string }) {
        return this.claims.decide(ctx, id, false, dto.reason);
    }

    @ApiOperation({ summary: 'Pay an approved expense claim (creates the expense record)' })
    @Post('claims/:id/pay')
    @RequirePermission('finance.expense_claims.approve')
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
    @ApiOperation({ summary: 'Income & expense overview: totals, trend, categories, cash position' })
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.dashboard(ctx, q);
    }

    @ApiOperation({ summary: 'Profit and loss report (compare to previous period or year)' })
    @Get('reports/profit-loss')
    @RequirePermission('finance.profit_loss.read')
    async profitLoss(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.profitLoss(ctx, q);
    }

    @ApiOperation({ summary: 'VAT report (group_by rate, category, counterparty or month)' })
    @Get('reports/vat')
    @RequirePermission('finance.vat.read')
    vat(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.vat(ctx, q);
    }

    @ApiOperation({ summary: 'Monthly cash in, cash out and net (cash basis)' })
    @Get('reports/cash-flow')
    @RequirePermission('finance.income.read', 'finance.expenses.read')
    cashFlow(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ReportRangeSchema)) q: S.ReportRange) {
        return this.reports.cashFlow(ctx, q);
    }

    @ApiOperation({ summary: 'Aging of open posted records (type=income|expense)' })
    @Get('reports/aging/:type')
    @RequireAnyPermission(...READ_ANY)
    aging(@CurrentOrg() ctx: OrgContext, @Param('type') type: string) {
        return this.reports.aging(ctx, z.nativeEnum(LedgerRecordType).parse(type.toUpperCase()));
    }

    @ApiOperation({ summary: 'Profitability by project or client, including approved time cost' })
    @Get('profitability')
    @RequirePermission('finance.profitability.read')
    profitability(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ProfitabilityQuerySchema)) q: S.ProfitabilityQuery) {
        return this.reports.profitability(ctx, q);
    }

    @ApiOperation({ summary: 'List budgets with planned and actual totals (year, status)' })
    @Get('budgets')
    @RequirePermission('finance.budgets.read')
    budgets(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.BudgetQuerySchema)) q: z.infer<typeof S.BudgetQuerySchema>) {
        return this.planning.listBudgets(ctx, q.year, q.status);
    }

    @ApiOperation({ summary: 'Get a budget with planned vs actual per subject and month' })
    @Get('budgets/:id')
    @RequirePermission('finance.budgets.read')
    budget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.getBudget(ctx, id);
    }

    @ApiOperation({ summary: 'Create a budget' })
    @Post('budgets')
    @RequirePermission('finance.budgets.manage')
    createBudget(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateBudgetSchema)) dto: S.CreateBudgetDto) {
        return this.planning.createBudget(ctx, dto);
    }

    @ApiOperation({ summary: 'Update a budget (given lines replace the existing ones)' })
    @Patch('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    updateBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateBudgetSchema)) dto: S.UpdateBudgetDto) {
        return this.planning.updateBudget(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Move a budget to the trash' })
    @Delete('budgets/:id')
    @RequirePermission('finance.budgets.manage')
    deleteBudget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.planning.deleteBudget(ctx, id);
    }

    @ApiOperation({ summary: 'List financial periods (year, type, status)' })
    @Get('periods')
    @RequireAnyPermission(...READ_ANY)
    periods(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.PeriodQuerySchema)) q: z.infer<typeof S.PeriodQuerySchema>) {
        return this.planning.listPeriods(ctx, q);
    }

    @ApiOperation({ summary: 'Get a period with its summary and VAT returns (basis=ACCRUAL|CASH)' })
    @Get('periods/:id')
    @RequireAnyPermission(...READ_ANY)
    period(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query('basis') basis?: string) {
        return this.planning.getPeriod(ctx, id, basis === 'CASH' ? LedgerReportBasis.CASH : LedgerReportBasis.ACCRUAL);
    }

    @ApiOperation({ summary: 'Create a financial period' })
    @Post('periods')
    @RequirePermission('finance.periods.manage')
    createPeriod(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreatePeriodSchema)) dto: z.infer<typeof S.CreatePeriodSchema>) {
        return this.planning.createPeriod(ctx, dto);
    }

    @ApiOperation({ summary: 'Generate the month, quarter or year periods of a fiscal year' })
    @Post('periods/generate')
    @RequirePermission('finance.periods.manage')
    generatePeriods(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.GeneratePeriodsSchema)) dto: z.infer<typeof S.GeneratePeriodsSchema>) {
        return this.planning.generatePeriods(ctx, dto);
    }

    @Post('periods/:id/:action')
    @RequirePermission('finance.periods.manage')
    @ApiOperation({ summary: 'close | reopen | lock' })
    periodAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.planning.setPeriodStatus(ctx, id, z.enum(['close', 'reopen', 'lock']).parse(action));
    }

    @ApiOperation({ summary: 'Prepare or refresh the draft VAT return of a closed period' })
    @Post('vat-returns')
    @RequirePermission('finance.vat.manage')
    createVatReturn(@CurrentOrg() ctx: OrgContext, @Body(ZBody(z.object({ period_id: z.string().uuid(), basis: z.nativeEnum(LedgerReportBasis).optional() }))) dto: { period_id: string; basis?: LedgerReportBasis }) {
        return this.planning.createVatReturn(ctx, dto.period_id, dto.basis);
    }

    @ApiOperation({ summary: 'Mark a VAT return as filed or paid (file | paid)' })
    @Post('vat-returns/:id/:action')
    @RequirePermission('finance.vat.manage')
    vatReturnAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Body(ZBody(z.object({ authority_reference: z.string().max(120).nullable().optional(), document_id: z.string().uuid().nullable().optional(), notes: z.string().max(2000).nullable().optional() }))) dto: { authority_reference?: string | null; document_id?: string | null; notes?: string | null }) {
        return this.planning.updateVatReturn(ctx, id, z.enum(['file', 'paid']).parse(action), dto);
    }

    @ApiOperation({ summary: 'List ledger insights (open by default; status, kind)' })
    @Get('insights')
    @RequireAnyPermission(...READ_ANY)
    insights(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.InsightQuerySchema)) q: S.InsightQuery) {
        return this.planning.listInsights(ctx, q);
    }

    @ApiOperation({ summary: 'Detect unusual expenses, suspected duplicates and budget overruns' })
    @Post('insights/detect')
    @RequireAnyPermission(...UPDATE_ANY)
    detect(@CurrentOrg() ctx: OrgContext) {
        return this.planning.detectInsights(ctx);
    }

    @ApiOperation({ summary: 'Accept or dismiss an insight (accepting a category suggestion updates the record)' })
    @Post('insights/:id/:action')
    @RequireAnyPermission(...UPDATE_ANY)
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.planning.resolveInsight(ctx, id, z.enum(['accept', 'dismiss']).parse(action) === 'accept');
    }
}
