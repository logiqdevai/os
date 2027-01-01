import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { LedgerConfigService } from '../services/ledger-config.service';
import { LedgerSuppliersService } from '../services/ledger-suppliers.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { LEDGER_READ_ANY } from '../ledger.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import * as S from '../dto/ledger.schemas';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';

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
    @RequireAnyPermission(...LEDGER_READ_ANY, 'finance.ledger_settings.manage')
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
    @RequireAnyPermission(...LEDGER_READ_ANY, 'finance.categories.manage')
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
    @RequireAnyPermission(...LEDGER_READ_ANY, 'finance.categories.manage')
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
