import { Body, Controller, Delete, ForbiddenException, Get, Header, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { RefundStatus } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { isAgentChannel, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CatalogService } from './services/catalog.service';
import { BillingProfilesService } from './services/billing-profiles.service';
import { InvoicesService } from './services/invoices.service';
import { InvoiceTimeService } from './services/invoice-time.service';
import { PaymentsService } from './services/payments.service';
import { SubscriptionsService } from './services/subscriptions.service';
import { PaymentProvidersService } from './services/payment-providers.service';
import { BillingSetupService } from './services/billing-setup.service';
import { FinanceReportsService } from './services/finance-reports.service';
import * as S from './dto/billing.schemas';

const ParsedQuery = (schema: z.ZodType) => new ZodValidationPipe(schema);

/** 08 catalog (products, prices, tax rates, coupons) and customer billing profiles. */
@ApiTags('Billing · Catalog & customers')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(JwtGuard, PermissionsGuard)
export class CatalogController {
    constructor(
        private readonly catalog: CatalogService,
        private readonly profiles: BillingProfilesService,
    ) { }

    @ApiOperation({
        summary: 'List products',
        description: [
            'Returns a paginated list of catalog products and services, each with its active prices (oldest first) and its default tax rate.',
            '',
            '- Archived products are left out by default; `archived=true` returns only archived products.',
            '- `type` and `active` filter by product type and active flag.',
            '- `search` matches the name and description (case-insensitive).',
            '- `order_by` accepts `name` (default), `created_at` or `type`.',
        ].join('\n'),
    })
    @Get('products')
    @RequirePermission('finance.catalog.read')
    products(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.ProductQuerySchema)) q: S.ProductQuery) {
        return this.catalog.listProducts(ctx, q);
    }

    @ApiOperation({
        summary: 'Get a product',
        description: 'Returns one product with all of its prices (active and inactive, oldest first), its default tax rate and `_count` of the invoice lines and subscription items that use it. Answers `404` `product_not_found` when the product does not exist in your organization.',
    })
    @ApiParam({ name: 'id', description: 'ID of the product (UUID).' })
    @Get('products/:id')
    @RequirePermission('finance.catalog.read')
    product(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.catalog.getProduct(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a product',
        description: [
            'Creates a catalog product, optionally with up to 20 prices in the same call. The product is used by deals, proposals, invoices and subscriptions. A unique URL slug is generated from the name.',
            '',
            'A price is recurring when `type` is `RECURRING` or an `interval` is set; recurring prices default to a monthly interval with `interval_count` 1. `default_tax_rate_id` must be a tax rate of your organization (`404` `tax_rate_not_found` otherwise).',
            '',
            'Records the `finance.product.created` audit event and publishes the `finance.product.created` event.',
        ].join('\n'),
    })
    @Post('products')
    @RequirePermission('finance.catalog.manage')
    createProduct(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateProductSchema)) dto: S.CreateProductDto) {
        return this.catalog.createProduct(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a product',
        description: 'Updates the name, type, description, unit, default tax rate or active flag of a product. Prices are managed separately with the price endpoints. Returns the product with its prices. Records the `finance.product.updated` audit event (before and after values) and publishes `finance.product.updated`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the product (UUID).' })
    @Patch('products/:id')
    @RequirePermission('finance.catalog.manage')
    updateProduct(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateProductSchema)) dto: S.UpdateProductDto) {
        return this.catalog.updateProduct(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a product',
        description: 'Archives a product and sets it inactive, so it no longer appears in the default product list or pickers. Invoices and subscriptions that already use it are not changed. Restore it with the restore endpoint. Publishes `finance.product.archived`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the product (UUID).' })
    @Post('products/:id/archive')
    @RequirePermission('finance.catalog.manage')
    archiveProduct(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.catalog.archiveProduct(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived product',
        description: 'Clears the archive date of a product and sets it active again. Publishes `finance.product.restored`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the product (UUID).' })
    @Post('products/:id/restore')
    @RequirePermission('finance.catalog.manage')
    restoreProduct(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.catalog.archiveProduct(ctx, id, false);
    }

    @ApiOperation({
        summary: 'Add a price to a product',
        description: 'Adds a one-time or recurring price to a product. Amounts are decimal values in the price `currency`. A price is recurring when `type` is `RECURRING` or an `interval` is set (default interval `MONTH`, count 1). Returns the new price and records the `finance.price.created` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the product the price belongs to (UUID).' })
    @Post('products/:id/prices')
    @RequirePermission('finance.catalog.manage')
    addPrice(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PriceSchema)) dto: S.PriceDto) {
        return this.catalog.addPrice(ctx, id, dto);
    }

    @Patch('prices/:id')
    @RequirePermission('finance.catalog.manage')
    @ApiOperation({
        summary: 'Update a price',
        description: [
            'Updates a price. Prices keep the history of the invoices and subscriptions that used them:',
            '',
            '- When the price is already used on an invoice line or subscription item and you change `unit_amount` or `currency`, the old price is deactivated and a **new price** is created with your changes. The response is the new price (its `id` differs from the one in the path).',
            '- Otherwise the price is updated in place.',
            '',
            'Records the `finance.price.updated` audit event, including `replaced_by` when a new price was created.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the price (UUID).' })
    updatePrice(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.PriceSchema.partial())) dto: Partial<S.PriceDto>) {
        return this.catalog.updatePrice(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List tax rates',
        description: 'Returns the tax rates of your organization, default rate first, then by percentage (highest first) and name. Only active rates are returned unless `include_inactive=true`. Each rate includes `_count` of the invoice lines and products that use it. Not paginated.',
    })
    @ApiQuery({ name: 'include_inactive', required: false, description: 'Set to `true` to include inactive tax rates. Default: active rates only.', schema: { type: 'string', enum: ['true', 'false'] } })
    @Get('tax-rates')
    @RequireAnyPermission('finance.catalog.read', 'finance.invoices.read', 'finance.expenses.read', 'finance.income.read')
    taxRates(@CurrentOrg() ctx: OrgContext, @Query('include_inactive') inactive?: string) {
        return this.catalog.listTaxRates(ctx, inactive === 'true');
    }

    @ApiOperation({
        summary: 'Create a tax rate',
        description: [
            'Creates a tax (VAT) rate that invoices, products and ledger records can use.',
            '',
            '- `is_default: true` makes it the organization default and clears the flag on every other rate.',
            '- `is_reverse_charge: true` stores the rate with a percentage of `0`, whatever `percentage` you send.',
            '- `behavior` decides whether prices using the rate are tax-exclusive (tax added on top) or tax-inclusive (tax extracted from the price).',
            '',
            'Records the `finance.tax_rate.created` audit event.',
        ].join('\n'),
    })
    @Post('tax-rates')
    @RequirePermission('finance.catalog.manage')
    createTaxRate(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateTaxRateSchema)) dto: S.CreateTaxRateDto) {
        return this.catalog.createTaxRate(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a tax rate',
        description: 'Updates a tax rate. The percentage of a rate that is already used on invoice lines cannot change: the API answers `409` `tax_rate_in_use`, so create a new rate instead. `is_default: true` clears the default flag on every other rate. Records the `finance.tax_rate.updated` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the tax rate (UUID).' })
    @Patch('tax-rates/:id')
    @RequirePermission('finance.catalog.manage')
    updateTaxRate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateTaxRateSchema)) dto: S.UpdateTaxRateDto) {
        return this.catalog.updateTaxRate(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List coupons',
        description: 'Returns the discount coupons of your organization, newest first. Only active coupons are returned unless `include_inactive=true`. Each coupon includes its `redemptions` count, which goes up every time an invoice using it is finalized. Not paginated.',
    })
    @ApiQuery({ name: 'include_inactive', required: false, description: 'Set to `true` to include inactive coupons. Default: active coupons only.', schema: { type: 'string', enum: ['true', 'false'] } })
    @Get('coupons')
    @RequirePermission('finance.catalog.read')
    coupons(@CurrentOrg() ctx: OrgContext, @Query('include_inactive') inactive?: string) {
        return this.catalog.listCoupons(ctx, inactive === 'true');
    }

    @ApiOperation({
        summary: 'Create a coupon',
        description: [
            'Creates a percentage or fixed-amount discount that can be applied to invoices and subscriptions. The discount is spread over the invoice lines before tax.',
            '',
            '- A `PERCENTAGE` coupon has a `value` of at most 100; a `FIXED` coupon needs a `currency` and only applies to invoices in that currency.',
            '- `code` is optional, stored in upper case and must be unique in your organization (`409` `coupon_code_taken`).',
            '- `valid_from`, `valid_until` and `max_redemptions` limit when and how often the coupon can be used.',
            '',
            'Records the `finance.coupon.created` audit event.',
        ].join('\n'),
    })
    @Post('coupons')
    @RequirePermission('finance.catalog.manage')
    createCoupon(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateCouponSchema)) dto: S.CreateCouponDto) {
        return this.catalog.createCoupon(ctx, dto);
    }

    @ApiOperation({
        summary: 'Activate or deactivate a coupon',
        description: 'Turns a coupon on (`activate`) or off (`deactivate`). Inactive coupons cannot be applied to new invoices or subscriptions; invoices that already use the coupon keep their discount. Records the `finance.coupon.activated` or `finance.coupon.deactivated` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the coupon (UUID).' })
    @ApiParam({ name: 'action', description: 'What to do with the coupon.', enum: ['activate', 'deactivate'] })
    @Post('coupons/:id/:action')
    @RequirePermission('finance.catalog.manage')
    couponAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.catalog.setCouponActive(ctx, id, z.enum(['activate', 'deactivate']).parse(action) === 'activate');
    }

    @ApiOperation({
        summary: 'List billing profiles',
        description: [
            'Returns a paginated list of customer billing profiles (one per CRM company), sorted by legal name. `search` matches the legal name, the company name and the billing e-mail.',
            '',
            'Each profile includes the company, `_count` of invoices and live subscriptions (`ACTIVE`, `TRIALING`, `PAST_DUE`), `outstanding` (amount due on open invoices) and `lifetime_paid`. `lifetime_paid` is `null` unless you hold `finance.payments.read`.',
            '',
            'With a scoped `finance.invoices.read` grant you only see profiles of the customers in your scope.',
        ].join('\n'),
    })
    @Get('billing-profiles')
    @RequirePermission('finance.invoices.read')
    profilesList(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.BillingProfileQuerySchema)) q: S.BillingProfileQuery) {
        return this.profiles.findAll(ctx, q);
    }

    @Get('billing-profiles/suggest')
    @RequirePermission('finance.billing_profiles.manage')
    @ApiOperation({
        summary: 'Suggest billing profile values for a company',
        description: [
            'Returns the values a new billing profile would get from a CRM company, so you can prefill a create form. Nothing is saved.',
            '',
            'The response holds `legal_name` (legal name, else the company name), `billing_email` (the company e-mail, else the e-mail of its first contact that has one), `billing_contact_ids`, `vat_number`, `tax_id`, `currency` (company currency, else the organization default, else `EUR`) and `billing_address`. `existing_profile_id` is set when the company already has a profile.',
            '',
            'Answers `404` `company_not_found` when the company does not exist in your organization.',
        ].join('\n'),
    })
    @ApiQuery({ name: 'company_id', required: true, description: 'ID of the CRM company to read the values from (UUID).', schema: { type: 'string', format: 'uuid' } })
    profileSuggest(@CurrentOrg() ctx: OrgContext, @Query('company_id', ParseUUIDPipe) companyId: string) {
        return this.profiles.suggestFromCompany(ctx, companyId);
    }

    @Get('billing-profiles/:id')
    @RequirePermission('finance.invoices.read')
    @ApiOperation({
        summary: 'Get a billing profile',
        description: [
            'Returns one billing profile, looked up by its own ID or by the ID of its CRM company.',
            '',
            'The response includes the company, saved payment methods (card brand and last 4 digits only), the dunning policy, the preferred payment provider connection, a `balance` summary (`outstanding`, `open_invoices`, `invoiced`, `paid`), the 10 most recent invoices and subscriptions, and the 10 most recent payments.',
            '',
            '`balance.paid` is `null` and `recent_payments` is empty unless you hold `finance.payments.read`. With a scoped `finance.invoices.read` grant you only see profiles of customers in your scope; others answer `404` `billing_profile_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the billing profile, or ID of its CRM company (UUID).' })
    profile(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.profiles.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a billing profile',
        description: [
            'Creates the billing profile of a CRM company: the legal name, billing e-mail and contacts, addresses, tax ids, currency, payment terms and dunning policy used when you invoice that customer.',
            '',
            'When omitted, `currency` falls back to the company currency, then the organization default, then `EUR`; `vat_number` falls back to the company VAT number. A company has at most one profile: a second one answers `409` `billing_profile_exists`. Unknown `dunning_policy_id` or `preferred_provider_connection_id` answer `404`.',
            '',
            'Records the `finance.billing_profile.created` audit event and adds an activity to the company timeline.',
        ].join('\n'),
    })
    @Post('billing-profiles')
    @RequirePermission('finance.billing_profiles.manage')
    createProfile(@CurrentOrg() ctx: OrgContext, @Body(ZBody(S.CreateBillingProfileSchema)) dto: S.CreateBillingProfileDto) {
        return this.profiles.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a billing profile',
        description: 'Updates a billing profile; only the fields you send change. Changing `vat_number` resets its VAT validation status to `UNKNOWN`. The company of a profile cannot change. Records the `finance.billing_profile.updated` audit event with before and after values.',
    })
    @ApiParam({ name: 'id', description: 'ID of the billing profile, or ID of its CRM company (UUID).' })
    @Patch('billing-profiles/:id')
    @RequirePermission('finance.billing_profiles.manage')
    updateProfile(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateBillingProfileSchema)) dto: S.UpdateBillingProfileDto) {
        return this.profiles.update(ctx, id, dto);
    }
}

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
    list(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.InvoiceQuerySchema)) q: S.InvoiceQuery) {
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
    proposalSources(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.ProposalSourcesQuerySchema)) q: { billing_profile_id: string }) {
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
    creditNotes(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.CreditNoteQuerySchema)) q: S.CreditNoteQuery) {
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
    creditNoteAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string) {
        return this.payments.creditNoteAction(ctx, id, z.enum(['issue', 'apply', 'void']).parse(action));
    }
}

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
    list(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.PaymentQuerySchema)) q: S.PaymentQuery) {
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
    allocate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(z.object({ allocations: z.array(S.AllocationSchema).min(1).max(50).describe('Invoices to allocate to, with the amount for each (1 to 50).') }))) dto: { allocations: { invoice_id: string; amount: string }[] }) {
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
    @ApiQuery({ name: 'status', required: false, description: 'Only refunds with this status.', schema: { type: 'string', enum: Object.values(RefundStatus) } })
    @Get('refunds')
    @RequirePermission('finance.payments.read')
    refunds(@CurrentOrg() ctx: OrgContext, @Query('status') status?: string) {
        return this.payments.listRefunds(ctx, status ? z.nativeEnum(RefundStatus).parse(status) : undefined);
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
    subs(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.SubscriptionQuerySchema)) q: S.SubscriptionQuery) {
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
    links(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.PaymentLinkQuerySchema)) q: S.PaymentLinkQuery) {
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
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(ParsedQuery(S.FinanceRangeSchema)) q: S.FinanceRange) {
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
    report(@CurrentOrg() ctx: OrgContext, @Param('report') report: string, @Query(ParsedQuery(S.FinanceRangeSchema)) q: S.FinanceRange) {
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
    exportReport(@CurrentOrg() ctx: OrgContext, @Param('report') report: string, @Query(ParsedQuery(S.FinanceRangeSchema)) q: S.FinanceRange) {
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

/** Provider webhooks: public, verified with the connection's own signing secret, idempotent (ProviderWebhookEvent). */
@ApiTags('Billing · Webhooks')
@Controller('webhooks/payments')
@UseGuards(JwtGuard)
export class PaymentWebhooksController {
    constructor(private readonly providers: PaymentProvidersService) { }

    @ApiOperation({
        summary: 'Receive a payment provider webhook',
        description: 'Endpoint the payment provider calls with events for one connection. The request is verified with the signing secret of that connection (`stripe-signature` header) and stored once per provider event ID, so retries are processed only once. Handles successful and failed payments, refunds, disputes and payouts. Answers `400` `webhook_rejected` for an unknown connection or missing signature and `400` `webhook_failed` when processing fails (the provider retries).',
    })
    @ApiParam({ name: 'connectionId', description: 'ID of the payment provider connection the events belong to (UUID).' })
    @Post(':connectionId')
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    receive(@Param('connectionId', ParseUUIDPipe) connectionId: string, @Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
        return this.providers.handleWebhook(connectionId, req.rawBody, signature);
    }
}
