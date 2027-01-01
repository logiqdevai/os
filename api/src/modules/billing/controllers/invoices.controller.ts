import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { InvoicesService } from '../services/invoices.service';
import { InvoiceTimeService } from '../services/invoice-time.service';
import { PaymentsService } from '../services/payments.service';
import { PaymentProvidersService } from '../services/payment-providers.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/billing.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';

/** 08 invoices and credit notes. */
@ApiTags('Billing · Invoices')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtGuard, PermissionsGuard)
export class InvoicesController {
    constructor(
        private readonly invoices: InvoicesService,
        private readonly invoiceTime: InvoiceTimeService,
        private readonly payments: PaymentsService,
        private readonly providers: PaymentProvidersService,
    ) { }

    @ApiOperation({
        summary: 'List invoices',
        description: [
            'Returns a paginated list of invoices with their customer, billing profile, project and line count.',
            '',
            '- `status` takes one or more statuses, comma-separated (e.g. `OPEN,OVERDUE`); `overdue=true` is a shortcut for `OVERDUE`.',
            '- `needs_approval=true` returns drafts that are not approved yet.',
            '- `company_id`, `billing_profile_id`, `project_id` and `subscription_id` filter by relation; `from` and `to` filter on the issue date (inclusive).',
            '- `search` matches the invoice number, company name and billing profile legal name.',
            '- `order_by` accepts `created_at` (default), `issue_date`, `due_date`, `total`, `amount_due` or `number`.',
            '',
            'The response also has a `summary` array with the count, total and amount due per status over all invoices you can see (not only the current filters). With a scoped `finance.invoices.read` grant you only see invoices of your branches, customers or projects.',
        ].join('\n'),
    })
    @Get('invoices')
    @RequirePermission('finance.invoices.read')
    list(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.InvoiceQuerySchema)) q: S.InvoiceQuery) {
        return this.invoices.findAll(ctx, q);
    }

    @Get('invoices/proposal-sources')
    @RequirePermission('finance.invoices.create')
    @ApiOperation({
        summary: 'List proposals to prefill an invoice from',
        description: [
            'Returns up to 50 proposals of the customer behind `billing_profile_id` that an invoice can be prefilled from: proposals that are accepted, approved, sent or viewed and not archived, most recently updated first.',
            '',
            'For each proposal the response gives the version to use (`version_id`: the accepted version, else the sent one, else the current one), `invoiced` (the number of non-void invoices already linked to it) and `lines` already mapped to invoice lines. Optional items the customer did not select are left out, and each line gets the active, tax-exclusive tax rate of your organization with the same percentage (the default rate when several match).',
            '',
            'Send `proposal_id` and `proposal_version_id` with the lines when you create the invoice. Answers `403` `out_of_scope` when the customer is outside your `finance.invoices.create` scope.',
        ].join('\n'),
    })
    proposalSources(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.ProposalSourcesQuerySchema)) q: { billing_profile_id: string }) {
        return this.invoices.proposalSources(ctx, q.billing_profile_id);
    }

    @Get('invoices/:id')
    @RequirePermission('finance.invoices.read')
    @ApiOperation({
        summary: 'Get an invoice',
        description: [
            'Returns one invoice with everything needed to show or print it: line items (with tax rate, product and the number of linked time entries), payment allocations, credit notes, reminders, active payment links, coupon, subscription, contract, branch and revision links.',
            '',
            'It also includes `credited_amount` (sum of applied credit notes), `created_by` and `approved_by`, an `approval` block (whether a rule requires approval, the matching rule and the approval history), `seller` (your organization legal name, display name, logo and country) and `timeline` (the last 100 audit events of the invoice).',
            '',
            'Invoices outside your `finance.invoices.read` scope answer `404` `invoice_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID) or its number, e.g. `INV-2026-0042` (drafts carry a temporary `DRAFT-…` number).' })
    get(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.invoices.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a draft invoice',
        description: [
            'Creates a `DRAFT` invoice for a billing profile. Drafts get a temporary `DRAFT-…` number; the gap-free invoice number is assigned when the invoice is finalized (approved or sent).',
            '',
            '**Defaults.** `currency` defaults to the billing profile currency. Notes, payment instructions and footer come from `template_id` or the default invoice template. `due_date` defaults to `issue_date` plus the template or profile payment terms.',
            '',
            '**Amounts.** Each line is `quantity × unit_amount − discount_amount + adjustment_amount`, taxed by its tax rate (`tax_rate_id`, else `tax_percent`, else the product default rate). Inclusive rates extract the tax from the amount. Customers marked reverse charge or tax exempt get 0% tax. A coupon is spread over the lines pro rata before tax. All amounts are rounded half-up to 2 decimals and returned as decimal strings.',
            '',
            '**Errors.** `403` `out_of_scope` when the customer, project or branch is outside your scope; `403` `permission_denied` when a line has a non-zero `adjustment_amount` and you lack `finance.adjustments.manage`; `404` for unknown references; `409` `coupon_invalid`, `coupon_exhausted` or `coupon_currency` for a coupon that cannot be used; `400` `invoice_proposal_customer_mismatch` when the proposal belongs to another customer.',
            '',
            'Records the `finance.invoice.created` audit event and adds an activity to the customer timeline.',
        ].join('\n'),
    })
    @Post('invoices')
    @RequirePermission('finance.invoices.create')
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateInvoiceSchema)) dto: S.CreateInvoiceDto) {
        return this.invoices.create(ctx, dto);
    }

    @Post('invoices/from-time')
    @RequirePermission('finance.invoices.create', 'time.entries.read_all')
    @ApiOperation({
        summary: 'Create a draft invoice from time entries',
        description: [
            'Bills approved, billable, not yet invoiced time entries on a new `DRAFT` invoice (billing model `TIME_AND_MATERIALS`) for `billing_profile_id`. Get the entry IDs from the unbilled time entries endpoint of the Time module.',
            '',
            '`group_by` decides the lines: one per project (default), per project and activity, or per entry. Entries with a different billing rate always go on separate lines. Each line is billed in hours (`unit` `h`) at the snapshotted billing rate, with the organization default tax rate. The invoice period spans the earliest to the latest entry date, and the project is set when all entries share one.',
            '',
            'The entries are marked invoiced and linked to their line; removing the line, deleting the draft or voiding the invoice releases them again. Errors: `400` `entries_customer_mismatch` when an entry is not on a project of this customer, `400` `entries_currency_mismatch` when an entry is priced in another currency, `403` `out_of_scope`. Returns the full invoice.',
        ].join('\n'),
    })
    fromTime(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.InvoiceFromTimeSchema)) dto: S.InvoiceFromTimeDto) {
        return this.invoiceTime.createFromTime(ctx, dto);
    }

    @Post('invoices/:id/time')
    @RequirePermission('finance.invoices.update', 'time.entries.read_all')
    @ApiOperation({
        summary: 'Add time entries to a draft invoice',
        description: [
            "Appends approved, billable, not yet invoiced time entries of the invoice's customer to a `DRAFT` invoice as new lines (grouped as with the create-from-time endpoint) and marks the entries invoiced. The totals are recalculated.",
            '',
            'Like any draft change, this clears an earlier approval and cancels pending approval steps. Errors: `409` `invoice_not_draft` when the invoice is finalized, `400` `entries_customer_mismatch` or `entries_currency_mismatch` when an entry does not match the customer or invoice currency. Returns the full invoice.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the draft invoice (UUID).' })
    addTime(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.AddTimeToInvoiceSchema)) dto: S.AddTimeToInvoiceDto) {
        return this.invoiceTime.addTime(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update a draft invoice',
        description: [
            'Updates a `DRAFT` invoice; only the fields you send change. Finalized invoices answer `409` `invoice_not_draft`: issue a credit note or a revision instead.',
            '',
            '**Lines.** When you send `lines`, they replace the lines of the draft. A line sent with the `id` of an existing line is updated in place, so the time entries it bills stay linked, and its unit, period, milestone and adjustment are kept when not sent. Lines without an `id` are added. Lines left out are deleted and the time entries they billed become billable again. Changing an adjustment needs `finance.adjustments.manage` (`403` `permission_denied`).',
            '',
            '**Coupon.** A coupon set with `coupon_id` gets the same checks as on create, and so does the kept coupon when you change `currency`: `404` `coupon_not_found`, `409` `coupon_invalid` (inactive or outside its dates), `coupon_exhausted` (no redemptions left) or `coupon_currency` (a fixed-amount coupon in another currency).',
            '',
            'Totals are recalculated. Any change clears an earlier approval and cancels pending approval steps. Records the `finance.invoice.updated` audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the draft invoice (UUID).' })
    @Patch('invoices/:id')
    @RequirePermission('finance.invoices.update')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateInvoiceSchema)) dto: S.UpdateInvoiceDto) {
        return this.invoices.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Move a draft invoice to the trash',
        description: 'Moves a `DRAFT` invoice to the Billing trash, where it can be restored until the trash retention period ends; pending approval steps are cancelled. Finalized invoices are never deleted and answer `409` `invoice_not_draft`: void them instead. When the draft is purged from the trash, the time entries it billed become billable again. Returns `id`, `trashed` and `purge_at`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the draft invoice (UUID).' })
    @Delete('invoices/:id')
    @RequirePermission('finance.invoices.delete')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.invoices.remove(ctx, id);
    }

    @ApiOperation({
        summary: 'Duplicate an invoice',
        description: 'Copies an invoice of any status into a new `DRAFT` for the same billing profile: lines, currency, project, contract, branch, billing model, collection settings, notes, payment instructions, footer and template. The coupon, dates and links to time entries are not copied. Returns the new draft.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice to copy (UUID).' })
    @Post('invoices/:id/duplicate')
    @RequirePermission('finance.invoices.create')
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.invoices.duplicate(ctx, id);
    }

    @Post('invoices/:id/approve')
    @RequirePermission('finance.invoices.approve')
    @ApiOperation({
        summary: 'Approve a draft invoice',
        description: [
            'Records your approval of a `DRAFT` invoice. When the matching approval rule has several steps, this approves the current step and the invoice stays a draft until the last step is approved.',
            '',
            'When the last step is approved, the invoice is **finalized**: it gets its gap-free number, `OPEN` status (or `SCHEDULED` when `scheduled_send_at` is in the future), issue date (today when empty) and due date, the coupon redemption is counted, and the income record in the ledger is updated. Approving does not send the invoice.',
            '',
            'Errors: `409` `invoice_not_draft`; `400` `invoice_negative` when the total is below zero; `403` `approval_self_not_allowed` when you created the invoice and the rule requires another approver; `403` `approval_not_assignee` when the step is assigned to another member. Returns the full invoice.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the draft invoice (UUID).' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ApproveSchema)) dto: { comment?: string | null }) {
        return this.invoices.approve(ctx, id, dto.comment);
    }

    @ApiOperation({
        summary: 'Reject a draft invoice',
        description: 'Rejects the pending approval of a `DRAFT` invoice with a reason; remaining approval steps are cancelled and the invoice stays a draft so it can be corrected and approved again. Answers `409` `invoice_not_draft` for finalized invoices. Records the `finance.invoice.rejected` audit event and returns the full invoice.',
    })
    @ApiParam({ name: 'id', description: 'ID of the draft invoice (UUID).' })
    @Post('invoices/:id/reject')
    @RequirePermission('finance.invoices.approve')
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ReasonSchema)) dto: { reason: string }) {
        return this.invoices.reject(ctx, id, dto.reason);
    }

    @ApiOperation({
        summary: 'Send an invoice',
        description: [
            'Sends an invoice to the customer by e-mail. A `DRAFT` is finalized first (number, `OPEN` status, dates); when an approval rule applies to it and it is not approved, the API answers `409` `invoice_needs_approval`. A `SCHEDULED` invoice becomes `OPEN`. You can send a finalized invoice again, for example to another address.',
            '',
            'Recipients are `to`, else the billing e-mail of the profile; with neither the API answers `400` `invoice_no_recipient`. `message` is added to the e-mail. Void invoices answer `409` `invoice_void`.',
            '',
            'Sets `sent_at`, records the `finance.invoice.sent` audit event, publishes `finance.invoice.sent` (which triggers the e-mail delivery) and updates the income record in the ledger. Returns the full invoice.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    @Post('invoices/:id/send')
    @RequirePermission('finance.invoices.send')
    send(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.SendInvoiceSchema)) dto: S.SendInvoiceDto) {
        return this.invoices.send(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Void an invoice',
        description: [
            'Voids a finalized invoice with a reason: its status becomes `VOID` and its amount due `0`. The invoice and its number are kept for audit.',
            '',
            'Time entries billed on it become billable again, its active payment links are disabled and the income record in the ledger follows. Errors: `409` `invoice_is_draft` (move drafts to the trash instead), `409` `invoice_void` when already void, `409` `invoice_has_payments` when payments are recorded: refund them or issue a credit note first. Returns the full invoice.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    @Post('invoices/:id/void')
    @RequirePermission('finance.invoices.void')
    void(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ReasonSchema)) dto: { reason: string }) {
        return this.invoices.void(ctx, id, dto.reason);
    }

    @ApiOperation({
        summary: 'Write off an invoice',
        description: [
            'Writes off part or all of the amount due of an unpaid invoice. Send `amount` for a partial write-off; leave it out to write off the full amount due. Each write-off is listed in `write_offs` (amount, reason, date) and added to `written_off_amount`, which lowers `amount_due`.',
            '',
            'A partial write-off keeps the invoice open for the rest: its status follows payments and the due date as usual, and payment links stay active. A write-off that leaves nothing due marks the invoice uncollectible (`uncollectible_at`): `amount_due` becomes `0`, the status stays `OVERDUE` for reporting and active payment links are disabled. The income record in the ledger gets a write-off settlement for each one.',
            '',
            'Errors: `409` `invoice_not_open` when the invoice is not open, pending, partially paid or overdue, or nothing is due; `409` `write_off_exceeds_due` when `amount` is more than the amount due. Returns the full invoice.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    @Post('invoices/:id/write-off')
    @RequirePermission('finance.adjustments.manage')
    writeOff(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.WriteOffSchema)) dto: S.WriteOffDto) {
        return this.invoices.writeOff(ctx, id, dto.reason, dto.amount);
    }

    @ApiOperation({
        summary: 'Send a payment reminder',
        description: 'Sends a payment reminder for an unpaid invoice with an optional `message`. A reminder row is stored with the number of days past the due date, the invoice reminder count goes up, and the `finance.invoice.reminder_due` event triggers the e-mail. Only open, pending, partially paid or overdue invoices with an amount due get reminders (`409` `invoice_not_open`). Returns the reminder.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    @Post('invoices/:id/remind')
    @RequirePermission('finance.invoices.send')
    remind(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RemindSchema)) dto: { message?: string | null }) {
        return this.invoices.remind(ctx, id, dto.message);
    }

    @ApiOperation({
        summary: 'Record a payment for an invoice',
        description: [
            'Records a manual payment received for one invoice and allocates it to that invoice. `amount` defaults to the full amount due; `method_type` defaults to `BANK_TRANSFER` and `received_at` to now.',
            '',
            'The invoice amount due and status (`PARTIALLY_PAID` or `PAID`) are recalculated and the payment is synced to the ledger. Drafts, void and paid invoices take no payments (`409` `invoice_not_open`); more than the amount due answers `400` `allocation_exceeds_due`. Returns the payment with its allocations.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    @Post('invoices/:id/payments')
    @RequirePermission('finance.payments.record')
    pay(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.InvoicePaymentSchema)) dto: S.InvoicePaymentDto) {
        return this.payments.recordForInvoice(ctx, id, dto);
    }

    @Post('invoices/:id/checkout')
    @RequirePermission('finance.invoices.send')
    @ApiOperation({
        summary: 'Create a hosted checkout for an invoice',
        description: [
            'Creates a hosted checkout page at the payment provider for the amount due of an unpaid, finalized invoice, and stores it as a single-use payment link. Use the returned `url` to let the customer pay online.',
            '',
            '**Routing.** The connection is `provider_connection_id`, else the invoice connection, else the billing profile preference, else the first active connection (by priority) that accepts the currency, preferring the invoice branch. With no match the API answers `400` `no_payment_provider`.',
            '',
            '`success_url` and `cancel_url` default to the invoice page in the app. The invoice gets the connection and `hosted_invoice_url`. When the customer pays, the provider webhook records the payment and allocates it. Answers `409` `invoice_not_open` when nothing is due. Returns `url`, `expires_at`, `payment_link_id` and the `connection` used.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice (UUID).' })
    checkout(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CheckoutSchema)) dto: S.CheckoutDto) {
        return this.providers.invoiceCheckout(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List credit notes',
        description: 'Returns a paginated list of credit notes, newest first, with their invoice and billing profile. `status` takes one or more statuses, comma-separated; `invoice_id` limits to one invoice; `search` matches the number, reason and legal name. You only see credit notes of invoices inside your `finance.invoices.read` scope.',
    })
    @Get('credit-notes')
    @RequirePermission('finance.invoices.read')
    creditNotes(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.CreditNoteQuerySchema)) q: S.CreditNoteQuery) {
        return this.payments.listCreditNotes(ctx, q);
    }

    @ApiOperation({
        summary: 'Create a credit note',
        description: [
            'Creates a credit note against a finalized invoice, as a `DRAFT` with a temporary number. Send `issue: true` to issue it (and number it) in the same call.',
            '',
            'Without `lines` the credit note copies every invoice line, crediting the full invoice. With `lines`, each line is `quantity × unit_amount` (quantity defaults to 1) plus tax at `tax_percent` (default 0), rounded half-up to 2 decimals.',
            '',
            'The total of all draft, issued and applied credit notes cannot exceed the invoice total (`400` `credit_exceeds_invoice`). Draft and void invoices answer `409` `invoice_not_final`. The invoice balance only changes when the credit note is applied.',
        ].join('\n'),
    })
    @Post('credit-notes')
    @RequirePermission('finance.credit_notes.manage')
    createCreditNote(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateCreditNoteSchema)) dto: S.CreateCreditNoteDto) {
        return this.payments.createCreditNote(ctx, dto);
    }

    @Post('credit-notes/:id/:action')
    @RequirePermission('finance.credit_notes.manage')
    @ApiOperation({
        summary: 'Issue, apply or void a credit note',
        description: [
            'Moves a credit note through its lifecycle:',
            '',
            '- `issue`: a `DRAFT` gets its gap-free `CN` number and becomes `ISSUED` (`409` `credit_note_not_draft` otherwise).',
            '- `apply`: an `ISSUED` credit note becomes `APPLIED` and reduces the amount due of its invoice; the income record in the ledger follows (`409` `credit_note_not_issued` otherwise).',
            '- `void`: cancels the credit note; voiding an applied one restores the invoice balance (`409` `credit_note_void` when already void).',
            '',
            'Returns the updated credit note.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the credit note (UUID).' })
    @ApiParam({ name: 'action', description: 'Lifecycle step to perform.', enum: ['issue', 'apply', 'void'] })
    creditNoteAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.CreditNoteActionSchema)) action: S.CreditNoteAction) {
        return this.payments.creditNoteAction(ctx, id, action);
    }
}
