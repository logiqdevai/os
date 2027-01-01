import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { RecurringExpensesService } from '../services/recurring-expenses.service';
import { ExpenseClaimsService } from '../services/expense-claims.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe, ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/ledger.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { z } from 'zod';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { withUtf8Name } from '@/shared/utils/files/upload-filename.utils';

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
    action(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.RecurringActionSchema)) action: S.RecurringAction) {
        if (action === 'generate-now') {
            if (!ctx.can('finance.expenses.create')) throw new ForbiddenException({ message: 'You do not have permission to do this (finance.expenses.create)', code: 'permission_denied' });
            return this.recurring.generateNow(ctx, id);
        }
        return this.recurring.setStatus(ctx, id, action);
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
        return this.claims.uploadReceipt(ctx, id, lineId, withUtf8Name(file));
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
