import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { PaymentsService } from '../services/payments.service';
import { SubscriptionsService } from '../services/subscriptions.service';
import { PaymentProvidersService } from '../services/payment-providers.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/billing.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';

/** 08 payments, refunds, subscriptions, payment links. */
@ApiTags('Billing · Payments & subscriptions')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtGuard, PermissionsGuard)
export class PaymentsController {
    constructor(
        private readonly payments: PaymentsService,
        private readonly subscriptions: SubscriptionsService,
        private readonly providers: PaymentProvidersService,
    ) { }

    @ApiOperation({
        summary: 'List payments',
        description: [
            'Returns a paginated list of payments with their billing profile, invoice allocations, provider connection and refund count.',
            '',
            '- `status` takes one or more payment statuses, comma-separated; `provider` filters by provider.',
            '- `billing_profile_id` and `company_id` filter by customer; `from` and `to` filter on the received date (inclusive).',
            '- `unallocated=true` returns payments not allocated to any invoice.',
            '- `search` matches the reference, the provider payment ID and the legal name.',
            '- `order_by` accepts `received_at`, `amount` or `created_at` (default).',
            '',
            '`totals` sums `amount`, `fees` and `refunded` over the matching successful and partially refunded payments. With a scoped `finance.payments.read` grant you only see payments of customers in your scope.',
        ].join('\n'),
    })
    @Get('payments')
    @RequirePermission('finance.payments.read')
    list(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.PaymentQuerySchema)) q: S.PaymentQuery) {
        return this.payments.findAll(ctx, q);
    }

    @ApiOperation({
        summary: 'Get a payment',
        description: 'Returns one payment with its billing profile, invoice allocations, refunds, disputes, provider connection, payment link and the last 50 audit events (`timeline`). Computed fields: `allocated_amount`, `unallocated_amount` (amount not yet allocated to invoices) and `refundable_amount` (amount minus what was refunded). Amounts are decimal strings in the payment currency.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment (UUID).' })
    @Get('payments/:id')
    @RequirePermission('finance.payments.read')
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.payments.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Get payment receipt data',
        description: 'Returns the data for a payment receipt: the full `payment` (as the get-payment endpoint), the `seller` (your organization legal name, display name, logo and country) and `issued_at` (today).',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment (UUID).' })
    @Get('payments/:id/receipt')
    @RequirePermission('finance.payments.read')
    receipt(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.payments.receipt(ctx, id);
    }

    @Post('payments')
    @RequirePermission('finance.payments.record')
    @ApiOperation({
        summary: 'Record a payment',
        description: [
            'Records a payment received outside a payment provider (bank transfer, cash, cheque…) with status `SUCCEEDED`, and optionally allocates it to one or more open invoices of the same customer and currency.',
            '',
            '**Defaults.** The customer is `billing_profile_id`, else the billing profile of the first allocated invoice (`400` `payment_no_customer` with neither). `currency` defaults to the first invoice, then the profile currency. `method_type` defaults to `BANK_TRANSFER`; `provider` to `BANK` for bank transfers, else `MANUAL`. `received_at` defaults to now. `tax_amount` (the VAT share booked in the ledger) defaults to the tax share of the allocated invoices.',
            '',
            '**Allocation errors.** `400` `allocation_customer_mismatch` or `allocation_currency_mismatch` for an invoice of another customer or currency, `409` `invoice_not_open` for an invoice that takes no payments, `400` `allocation_exceeds_due` or `allocation_exceeds_payment` when amounts are too high.',
            '',
            'Invoice balances are recalculated, the `finance.payment.succeeded` event is published and the payment is synced to the ledger. Returns the payment.',
        ].join('\n'),
    })
    record(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.RecordPaymentSchema)) dto: S.RecordPaymentDto) {
        return this.payments.record(ctx, dto);
    }

    @ApiOperation({
        summary: 'Allocate a payment to invoices',
        description: 'Allocates the unallocated amount of a successful payment to one or more open invoices of the same customer and currency. Each invoice can be allocated once per payment (`409` `allocation_exists`). Errors as for recording a payment, plus `409` `payment_not_succeeded` when the payment is not `SUCCEEDED`. Invoice balances are recalculated and the ledger is synced. Returns the payment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment (UUID).' })
    @Post('payments/:id/allocations')
    @RequirePermission('finance.payments.record')
    allocate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.AllocatePaymentSchema)) dto: S.AllocatePaymentDto) {
        return this.payments.allocate(ctx, id, dto.allocations);
    }

    @ApiOperation({
        summary: 'Refund a payment',
        description: [
            'Requests a full or partial refund of a successful payment. `amount` cannot exceed the refundable amount minus refunds still pending (`400` `refund_exceeds_payment`).',
            '',
            'When a `REFUND` approval rule matches the amount, the refund stays `PENDING` until someone with `finance.refunds.approve` approves it. Otherwise it is processed at once: through the payment provider for online payments (`400` `refund_failed` when the provider refuses), or recorded directly for manual payments.',
            '',
            'A successful refund updates the payment status (`PARTIALLY_REFUNDED` or `REFUNDED`), recalculates the allocated invoices, publishes `finance.payment.refunded` and syncs the ledger. Other errors: `409` `payment_not_refundable`, `409` `partial_refund_unsupported`. Returns the payment.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the payment (UUID).' })
    @Post('payments/:id/refunds')
    @RequirePermission('finance.payments.refund')
    refund(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RefundSchema)) dto: S.RefundDto) {
        return this.payments.refund(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List refunds',
        description: 'Returns up to 200 refunds, newest first, each with its payment (amount, currency and legal name of the customer). Filter by `status`. You only see refunds of payments inside your `finance.payments.read` scope.',
    })
    @Get('refunds')
    @RequirePermission('finance.payments.read')
    refunds(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.RefundQuerySchema)) q: S.RefundQuery) {
        return this.payments.listRefunds(ctx, q.status);
    }

    @ApiOperation({
        summary: 'Approve a pending refund',
        description: 'Approves the current approval step of a `PENDING` refund. When it was the last step, the refund is processed (through the provider for online payments). The member who requested the refund cannot approve it (`403` `approval_self_not_allowed`). Answers `409` `refund_not_pending` when the refund is not waiting for approval. Returns the payment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the refund (UUID).' })
    @Post('refunds/:id/approve')
    @RequirePermission('finance.refunds.approve')
    approveRefund(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.payments.approveRefund(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Reject a pending refund',
        description: 'Rejects a `PENDING` refund with a reason; the refund becomes `CANCELLED` and no money moves. The requester cannot reject their own refund (`403` `approval_self_not_allowed`). Answers `409` `refund_not_pending` when the refund is not waiting for approval. Returns the payment.',
    })
    @ApiParam({ name: 'id', description: 'ID of the refund (UUID).' })
    @Post('refunds/:id/reject')
    @RequirePermission('finance.refunds.approve')
    rejectRefund(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ReasonSchema)) dto: { reason: string }) {
        return this.payments.approveRefund(ctx, id, false, dto.reason);
    }

    @ApiOperation({
        summary: 'List subscriptions',
        description: [
            'Returns a paginated list of subscriptions with their company and items. `status` takes one or more statuses, comma-separated; `company_id` and `billing_profile_id` filter by customer; `search` matches the company name and item descriptions or product names. `order_by` accepts `created_at` (default), `current_period_end` or `period_amount`.',
            '',
            'The response also has `mrr` and `arr` (monthly and annual recurring revenue of the `ACTIVE` and `PAST_DUE` subscriptions you can see, as decimal strings, all currencies added together) and `active` (their count). With a scoped grant you only see subscriptions of your customers or projects.',
        ].join('\n'),
    })
    @Get('subscriptions')
    @RequirePermission('finance.subscriptions.read')
    subs(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.SubscriptionQuerySchema)) q: S.SubscriptionQuery) {
        return this.subscriptions.findAll(ctx, q);
    }

    @ApiOperation({
        summary: 'Get a subscription',
        description: 'Returns one subscription with its company, billing profile, project, coupon, items (with product and price), the 24 most recent invoices, provider connection and the last 50 audit events (`history`). Computed fields: `mrr` (monthly equivalent of the period amount) and `next_invoice_date` (end of the trial or current period; `null` when the subscription is not live or cancels at period end).',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Get('subscriptions/:id')
    @RequirePermission('finance.subscriptions.read')
    sub(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.subscriptions.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a subscription',
        description: [
            'Creates a recurring subscription for a billing profile. The platform runs the schedule itself: every period it creates and finalizes an invoice in advance.',
            '',
            '**Items.** Each item takes a catalog `price_id` (in the subscription currency, `409` `price_currency_mismatch` otherwise), a `product_id`, or a plain `unit_amount` (`409` `subscription_item_amount` when neither a price nor an amount is given). The period amount is the sum of `quantity × unit_amount`.',
            '',
            '**Defaults.** `currency` from the billing profile; `interval` and `interval_count` from the first recurring price, else monthly; `trial_days` and `setup_fee` from the prices; `start_date` today; `collection_method` `SEND_INVOICE`.',
            '',
            'With a trial the status is `TRIALING` and the first period starts when the trial ends. Without a trial the status is `ACTIVE` and, when the start date is today or earlier, the first invoice (including the setup fee) is created and finalized at once. Returns the subscription.',
        ].join('\n'),
    })
    @Post('subscriptions')
    @RequirePermission('finance.subscriptions.manage')
    createSub(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateSubscriptionSchema)) dto: S.CreateSubscriptionDto) {
        return this.subscriptions.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Change a subscription plan',
        description: 'Replaces all items of a live or paused subscription and recalculates the period amount; `interval` and `interval_count` change the billing interval. The change applies from the next invoice; the current period is not prorated. Answers `409` `subscription_not_live` for cancelled or expired subscriptions. Records an `upgraded`, `downgraded` or `changed` audit event and returns the subscription.',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/change-plan')
    @RequirePermission('finance.subscriptions.manage')
    changePlan(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ChangePlanSchema)) dto: S.ChangePlanDto) {
        return this.subscriptions.changePlan(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Pause a subscription',
        description: 'Pauses an `ACTIVE`, `TRIALING` or `PAST_DUE` subscription: no new invoices are created while it is `PAUSED`. With `resume_at`, the daily billing job resumes it on that date; without it, it stays paused until you resume it. Answers `409` `subscription_not_live` otherwise. Returns the subscription.',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/pause')
    @RequirePermission('finance.subscriptions.manage')
    pause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PauseSubscriptionSchema)) dto: { resume_at?: string | null }) {
        return this.subscriptions.pause(ctx, id, dto.resume_at);
    }

    @ApiOperation({
        summary: 'Resume a paused subscription',
        description: 'Resumes a `PAUSED` subscription: it becomes `ACTIVE`, a new period starts today, and the invoice of that period is created and finalized at once. Answers `409` `subscription_not_paused` otherwise. Returns the subscription.',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/resume')
    @RequirePermission('finance.subscriptions.manage')
    resume(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.subscriptions.resume(ctx, id);
    }

    @ApiOperation({
        summary: 'Cancel a subscription',
        description: [
            'Cancels a subscription, now or later:',
            '',
            '- `at: "now"` cancels at once (status `CANCELLED`).',
            '- `at: "period_end"` (default) schedules the cancellation for the end of the current period.',
            '- `at: "date"` schedules it for `date`.',
            '',
            'A scheduled cancellation is applied by the daily billing job and can be undone with the reactivate endpoint. Invoices already issued are not changed. Answers `409` `subscription_cancelled` when it is already cancelled or expired. Returns the subscription.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/cancel')
    @RequirePermission('finance.subscriptions.manage')
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.CancelSubscriptionSchema)) dto: S.CancelSubscriptionDto) {
        return this.subscriptions.cancel(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Undo a scheduled cancellation',
        description: 'Removes a scheduled cancellation (date, period-end flag and reason) so the subscription keeps renewing. Answers `409` `subscription_not_cancelling` when no cancellation is scheduled. A subscription that is already cancelled cannot be reactivated this way. Returns the subscription.',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/reactivate')
    @RequirePermission('finance.subscriptions.manage')
    reactivate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.subscriptions.reactivate(ctx, id);
    }

    @ApiOperation({
        summary: 'Invoice the current subscription period now',
        description: 'Creates and finalizes the invoice of the current subscription period now instead of waiting for the daily billing job. Idempotent: when a non-void invoice already exists for the period, that invoice is returned and nothing is created. The first invoice also bills the setup fee. Returns the invoice, or `null` when the subscription has no current period.',
    })
    @ApiParam({ name: 'id', description: 'ID of the subscription (UUID).' })
    @Post('subscriptions/:id/invoice-now')
    @RequirePermission('finance.subscriptions.manage', 'finance.invoices.create')
    invoiceNow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.subscriptions.invoicePeriod(ctx, id);
    }

    @ApiOperation({
        summary: 'List payment links',
        description: 'Returns a paginated list of payment links, newest first, with their invoice, billing profile, provider connection and number of payments. Filter by `status` or `invoice_id`; `search` matches the title.',
    })
    @Get('payment-links')
    @RequireAnyPermission('finance.payments.read', 'finance.payment_links.manage')
    links(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.PaymentLinkQuerySchema)) q: S.PaymentLinkQuery) {
        return this.providers.listLinks(ctx, q);
    }

    @ApiOperation({
        summary: 'Create a payment link',
        description: [
            'Creates a hosted payment page at the payment provider and returns it as a payment link you can share.',
            '',
            '- With `invoice_id`, the link is a single-use checkout for the amount due of that invoice (as the invoice checkout endpoint).',
            '- Otherwise the amount is `amount`, else the `unit_amount` of `price_id`, in `currency` (default: the price currency). `400` `payment_link_currency` or `payment_link_amount` when either is missing.',
            '',
            'The connection is `provider_connection_id`, else the first active connection that accepts the currency (`400` `no_payment_provider`). `expires_at` and `max_uses` limit the link; it becomes `COMPLETED` when `max_uses` is reached. `400` `payment_link_failed` when the provider refuses.',
        ].join('\n'),
    })
    @Post('payment-links')
    @RequirePermission('finance.payment_links.manage')
    createLink(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreatePaymentLinkSchema)) dto: S.CreatePaymentLinkDto) {
        return this.providers.createLink(ctx, dto);
    }

    @ApiOperation({
        summary: 'Disable a payment link',
        description: 'Sets a payment link to `DISABLED` so it no longer appears as active on its invoice. Records the `finance.payment_link.disabled` audit event and returns the link.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment link (UUID).' })
    @Post('payment-links/:id/disable')
    @RequirePermission('finance.payment_links.manage')
    disableLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.providers.disableLink(ctx, id);
    }
}
