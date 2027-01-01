import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CatalogService } from '../services/catalog.service';
import { BillingProfilesService } from '../services/billing-profiles.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZParsed } from '@/shared/pipes/zod-validation.pipe';
import * as S from '../dto/billing.schemas';
import { ZBody } from '@/shared/pipes/zod-body.pipe';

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
            '',
            'Also open to people who price deals (`crm.financials.read`) or edit proposals (`proposals.proposals.update`), so they can pick catalog items for line items.',
        ].join('\n'),
    })
    @Get('products')
    @RequireAnyPermission('finance.catalog.read', 'crm.financials.read', 'proposals.proposals.update')
    products(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.ProductQuerySchema)) q: S.ProductQuery) {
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
        description: 'Returns the tax rates of your organization, default rate first, then by percentage (highest first) and name. Only active rates are returned unless `include_inactive=true`. Each rate includes `_count` of the invoice lines and products that use it. Not paginated. Also open to people who price deals (`crm.financials.read`) or edit proposals (`proposals.proposals.update`), who pick a rate for each line item.',
    })
    @ApiQuery({ name: 'include_inactive', required: false, description: 'Set to `true` to include inactive tax rates. Default: active rates only.', schema: { type: 'string', enum: ['true', 'false'] } })
    @Get('tax-rates')
    @RequireAnyPermission('finance.catalog.read', 'finance.invoices.read', 'finance.expenses.read', 'finance.income.read', 'crm.financials.read', 'proposals.proposals.update')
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
    couponAction(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action', ZParsed(S.CouponActionSchema)) action: S.CouponAction) {
        return this.catalog.setCouponActive(ctx, id, action === 'activate');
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
    profilesList(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(S.BillingProfileQuerySchema)) q: S.BillingProfileQuery) {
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
