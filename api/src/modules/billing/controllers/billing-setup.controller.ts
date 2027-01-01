import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { PaymentProvidersService } from '../services/payment-providers.service';
import { BillingSetupService } from '../services/billing-setup.service';
import { FinanceReportsService } from '../services/finance-reports.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext, isAgentChannel } from '@/shared/authorization/interfaces/org-context.interface';
import { ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/billing.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';

/** 08 setup (providers, dunning, approvals, project billing) and dashboard / reports. */
@ApiTags('Billing · Setup & reports')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtGuard, PermissionsGuard)
export class BillingSetupController {
    constructor(
        private readonly providers: PaymentProvidersService,
        private readonly setup: BillingSetupService,
        private readonly reports: FinanceReportsService,
    ) { }

    @ApiOperation({
        summary: 'Get the billing dashboard',
        description: [
            "Returns the billing KPIs in your organization's default currency. Invoices and payments in other currencies are never mixed in; their open amounts are listed in `other_currencies`.",
            '',
            'The response holds `kpis` (outstanding and overdue amounts, MRR, ARR, active and trialing subscriptions, collected and fees this month, revenue and ARPU year to date, refunds year to date, payment success rate over the last 90 days), `monthly` (invoiced and collected for the last 12 months), `aging` buckets of open invoices, `status_counts`, `top_customers` and `recent_payments`. Figures are numbers rounded to 2 decimals.',
            '',
            '`branch_id` narrows the invoice figures and `connection_id` the payment figures. Without `finance.payments.read`, collected, fees, refunds and paid amounts are `null` (or `0` in `monthly`) and `recent_payments` is empty.',
        ].join('\n'),
    })
    @Get('dashboard')
    @RequirePermission('finance.dashboard.read')
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.FinanceRangeSchema)) q: S.FinanceRange) {
        return this.reports.dashboard(ctx, q);
    }

    @ApiOperation({
        summary: 'Run a billing report',
        description: [
            'Returns a tabular billing report as `columns` (key, label, type) and `rows`, for the range `from`–`to` (default: 1 January of this year to today; returned in the response).',
            '',
            '- `revenue`: net, tax, total and paid per month and currency.',
            '- `invoices`: every finalized invoice issued in the range.',
            '- `outstanding`: every unpaid invoice with days overdue (ignores the range).',
            '- `tax`: taxable amount and tax per tax rate and currency.',
            '- `customers`: invoiced, paid and outstanding per customer and currency.',
            '- `payments`: every payment received in the range.',
            '- `subscriptions`: every subscription with its MRR (ignores the range).',
            '',
            '`branch_id` narrows the invoice-based reports. Answers `404` `report_not_found` for an unknown report.',
        ].join('\n'),
    })
    @ApiParam({ name: 'report', description: 'Report to run.', enum: ['revenue', 'invoices', 'outstanding', 'tax', 'customers', 'payments', 'subscriptions'] })
    @Get('reports/:report')
    @RequirePermission('finance.reports.read')
    report(@CurrentOrg() ctx: OrgContext, @Param('report') report: string, @Query(ZParsed(S.FinanceRangeSchema)) q: S.FinanceRange) {
        return this.reports.report(ctx, report, q);
    }

    @ApiOperation({
        summary: 'Export a billing report as CSV',
        description: 'Runs the same report as the run-report endpoint and returns it as a UTF-8 CSV file, with the column labels as the header row. Every export records the `finance.report.exported` audit event with the report name, range and row count.',
    })
    @ApiParam({ name: 'report', description: 'Report to export.', enum: ['revenue', 'invoices', 'outstanding', 'tax', 'customers', 'payments', 'subscriptions'] })
    @Get('reports/:report/export')
    @RequirePermission('finance.reports.read', 'finance.reports.export')
    @Header('Content-Type', 'text/csv; charset=utf-8')
    exportReport(@CurrentOrg() ctx: OrgContext, @Param('report') report: string, @Query(ZParsed(S.FinanceRangeSchema)) q: S.FinanceRange) {
        return this.reports.exportCsv(ctx, report, q);
    }

    @ApiOperation({
        summary: 'List payment provider connections',
        description: 'Returns every payment provider connection of your organization, ordered by status and priority, with its account, mode (`live` or `test`), routing settings (currencies, method types, priority, default, branch), credential hints, the `webhook_url` to register at the provider, and `volume`, `fees` and `payments` over its successful payments. Secret keys are never returned.',
    })
    @Get('payment-providers')
    @RequirePermission('finance.payment_providers.manage')
    providersList(@CurrentOrg() ctx: OrgContext) {
        return this.providers.list(ctx);
    }

    @ApiOperation({
        summary: 'Get a payment provider connection',
        description: 'Returns one payment provider connection with its `webhook_url`, the 25 most recent webhook events received from the provider (type, received and processed times, error) and `disconnect_blockers`: active subscriptions, saved payment methods or online payments in progress that prevent disconnecting it. Secret keys are never returned.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment provider connection (UUID).' })
    @Get('payment-providers/:id')
    @RequirePermission('finance.payment_providers.manage')
    provider(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.providers.get(ctx, id);
    }

    @Post('payment-providers')
    @RequirePermission('finance.payment_providers.manage')
    @ApiOperation({
        summary: 'Connect a payment provider',
        description: [
            "Connects your organization's own payment provider account (bring your own keys). Only Stripe is available; Viva Wallet answers `409` `provider_not_supported`.",
            '',
            'Pass either `integration_connection_id` (credentials already saved in the integrations settings) or `credentials`. New credentials are verified with the provider, stored encrypted in a new integration connection and never returned. `mode` defaults to `test` for `sk_test`/`rk_test` keys, else `live`. The first connection of a mode becomes its default.',
            '',
            'The connection is then verified: it becomes `ACTIVE`, or `ERROR` with `last_error` when verification fails. `409` `provider_account_taken` when the same provider account is already connected. AI agents (MCP) cannot call this endpoint (`403` `channel_not_allowed`). Register the returned `webhook_url` at the provider.',
        ].join('\n'),
    })
    connect(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.ConnectProviderSchema)) dto: S.ConnectProviderDto) {
        if (isAgentChannel(ctx.channel)) throw new ForbiddenException({ message: 'AI agents cannot connect payment providers', code: 'channel_not_allowed' });
        return this.providers.connect(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a payment provider connection',
        description: 'Updates the display name and routing settings (currencies, method types, priority, default, branch, ledger payment method) of a connection; `is_default: true` clears the default flag on the other connections of the same mode. Send `credentials` to rotate the keys: they are verified, stored encrypted and the connection is verified again (`409` `provider_credentials_missing` when the connection has no stored credentials). The provider and mode cannot change.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment provider connection (UUID).' })
    @Patch('payment-providers/:id')
    @RequirePermission('finance.payment_providers.manage')
    updateProvider(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateProviderSchema)) dto: S.UpdateProviderDto) {
        return this.providers.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Verify a payment provider connection',
        description: 'Checks the stored keys with the provider and refreshes the account details and capabilities. On success the connection becomes `ACTIVE`; on failure it becomes `ERROR` with `last_error` and the call still answers `200` with the connection. Answers `409` `provider_disconnected` for a disconnected connection and `409` `provider_account_taken` when the account is connected elsewhere.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment provider connection (UUID).' })
    @Post('payment-providers/:id/verify')
    @RequirePermission('finance.payment_providers.manage')
    verify(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.providers.verify(ctx, id);
    }

    @ApiOperation({
        summary: 'Disconnect a payment provider',
        description: 'Disconnects a payment provider connection: it becomes `DISCONNECTED`, loses its default flag and its active payment links are disabled. Past payments keep their link to it. The call is refused with `409` `provider_disconnect_blocked` (and the list in `blockers`) while active subscriptions, saved payment methods or online payments in progress depend on it.',
    })
    @ApiParam({ name: 'id', description: 'ID of the payment provider connection (UUID).' })
    @Post('payment-providers/:id/disconnect')
    @RequirePermission('finance.payment_providers.manage')
    disconnect(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.providers.disconnect(ctx, id);
    }

    @ApiOperation({
        summary: 'List dunning policies',
        description: 'Returns the dunning policies of your organization, default first, each with its steps and `_count` of the billing profiles that use it. Billing profiles without a policy follow the default policy.',
    })
    @Get('dunning-policies')
    @RequireAnyPermission('finance.invoices.read', 'finance.dunning.manage')
    dunning(@CurrentOrg() ctx: OrgContext) {
        return this.setup.listDunning(ctx);
    }

    @ApiOperation({
        summary: 'Create a dunning policy',
        description: [
            'Creates a dunning policy: the steps the daily billing job takes for unpaid invoices, relative to their due date. Each step runs once per invoice when the invoice is `offset_days` past due (negative values run before the due date). Steps are stored sorted by offset.',
            '',
            'Actions: `REMINDER`, `RETRY_PAYMENT` and `NOTIFY_OWNER` send a reminder; `MARK_UNCOLLECTIBLE` writes the invoice off; `PAUSE_SUBSCRIPTION` and `CANCEL_SUBSCRIPTION` act on the subscription of a recurring invoice.',
            '',
            '`is_default: true` makes it the default policy and clears the flag on the others. `max_payment_retries` defaults to 3. `409` `dunning_policy_conflict` when the name is taken.',
        ].join('\n'),
    })
    @Post('dunning-policies')
    @RequirePermission('finance.dunning.manage')
    createDunning(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.DunningPolicySchema)) dto: S.DunningPolicyDto) {
        return this.setup.saveDunning(ctx, dto);
    }

    @ApiOperation({
        summary: 'Replace a dunning policy',
        description: 'Replaces the name, default flag, steps and retry count of a dunning policy with the values you send (send the full policy; omitted optional fields fall back to their defaults). Reminders already sent are kept. `409` `dunning_policy_conflict` when the name is taken.',
    })
    @ApiParam({ name: 'id', description: 'ID of the dunning policy (UUID).' })
    @Put('dunning-policies/:id')
    @RequirePermission('finance.dunning.manage')
    updateDunning(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.DunningPolicySchema)) dto: S.DunningPolicyDto) {
        return this.setup.saveDunning(ctx, dto, id);
    }

    @ApiOperation({
        summary: 'Delete a dunning policy',
        description: 'Permanently deletes a dunning policy. Records the `finance.dunning_policy.deleted` audit event and returns `{ "success": true }`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the dunning policy (UUID).' })
    @Delete('dunning-policies/:id')
    @RequirePermission('finance.dunning.manage')
    deleteDunning(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.setup.deleteDunning(ctx, id);
    }

    @ApiOperation({
        summary: 'List recent invoice reminders',
        description: 'Returns the 100 most recent invoice reminders of your organization (manual and from dunning), newest first, each with its action, days past due and invoice (number, amount due, currency and company name).',
    })
    @Get('reminders')
    @RequirePermission('finance.invoices.read')
    reminders(@CurrentOrg() ctx: OrgContext) {
        return this.setup.reminders(ctx);
    }

    @ApiOperation({
        summary: 'List pending billing approvals',
        description: [
            'Returns the billing approval inbox:',
            '',
            '- `items`: up to 200 pending approval steps for invoices, refunds, credit notes and write-offs, oldest first, with the rule name and the invoice or refund they refer to.',
            '- `invoices_awaiting`: draft invoices that an enabled invoice approval rule covers but nobody has approved yet, with `mine: true` when you created them.',
        ].join('\n'),
    })
    @Get('approvals')
    @RequireAnyPermission('finance.invoices.approve', 'finance.refunds.approve', 'finance.adjustments.approve')
    approvals(@CurrentOrg() ctx: OrgContext) {
        return this.setup.inbox(ctx);
    }

    @ApiOperation({
        summary: 'List approval rules',
        description: 'Returns the finance approval rules of your organization, grouped by entity type and ordered by priority. A rule applies to items of its `entity_type` whose amount lies between `min_amount` and `max_amount`, optionally limited to a currency, branch or ledger record type.',
    })
    @Get('approval-rules')
    @RequireAnyPermission('finance.approval_rules.manage', 'finance.invoices.approve')
    rules(@CurrentOrg() ctx: OrgContext) {
        return this.setup.listRules(ctx);
    }

    @ApiOperation({
        summary: 'Create an approval rule',
        description: [
            'Creates a rule that makes invoices, refunds, credit notes, write-offs, ledger records or expense claims wait for approval before they take effect.',
            '',
            'A rule matches by `entity_type`, amount range (`min_amount` default 0, `max_amount` open-ended when omitted), and optionally `currency`, `branch_id` and `record_type`. When several rules match, the lowest `priority` wins (default 100). `steps` (1 to 5) are approved in order; a step can be assigned to a member. `require_distinct_user` (default `true`) stops the creator from approving.',
            '',
            '`404` `approver_not_found` when an approver membership is not in your organization.',
        ].join('\n'),
    })
    @Post('approval-rules')
    @RequirePermission('finance.approval_rules.manage')
    createRule(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.ApprovalRuleSchema)) dto: S.ApprovalRuleDto) {
        return this.setup.saveRule(ctx, dto);
    }

    @ApiOperation({
        summary: 'Replace an approval rule',
        description: 'Replaces every setting of an approval rule with the values you send (omitted optional fields fall back to their defaults). Approvals already requested keep their steps. `404` `approval_rule_not_found` or `approver_not_found` for unknown IDs.',
    })
    @ApiParam({ name: 'id', description: 'ID of the approval rule (UUID).' })
    @Put('approval-rules/:id')
    @RequirePermission('finance.approval_rules.manage')
    updateRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ApprovalRuleSchema)) dto: S.ApprovalRuleDto) {
        return this.setup.saveRule(ctx, dto, id);
    }

    @ApiOperation({
        summary: 'Delete an approval rule',
        description: 'Permanently deletes an approval rule; items created afterwards no longer need it. Records the `finance.approval_rule.deleted` audit event and returns `{ "success": true }`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the approval rule (UUID).' })
    @Delete('approval-rules/:id')
    @RequirePermission('finance.approval_rules.manage')
    deleteRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.setup.deleteRule(ctx, id);
    }

    @ApiOperation({
        summary: 'List project billing settings',
        description: 'Returns up to 200 projects, sorted by name, each with its company, billing settings (`null` when none are saved) and `invoiced` totals (`total`, `amount_paid`, `amount_due`) over its finalized, non-void invoices. `search` matches the project name.',
    })
    @ApiQuery({ name: 'search', required: false, description: 'Case-insensitive match on the project name.', schema: { type: 'string' } })
    @Get('project-billing')
    @RequirePermission('finance.invoices.read')
    projectBilling(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.setup.listProjectBilling(ctx, search);
    }

    @ApiOperation({
        summary: 'Save project billing settings',
        description: 'Creates or replaces the billing settings of a project: billing model, currency, fixed amount, retainer interval, hourly rate, default product, automatic invoicing of milestones and time, billing interval and day, and the budget alert percentage. `404` `project_not_found` or `product_not_found` for unknown IDs. Records the `finance.project_billing.updated` audit event and returns the settings.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @Put('project-billing/:projectId')
    @RequirePermission('finance.project_billing.manage')
    saveProjectBilling(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body(ZBody(S.ProjectBillingSchema)) dto: S.ProjectBillingDto) {
        return this.setup.saveProjectBilling(ctx, projectId, dto);
    }
}
