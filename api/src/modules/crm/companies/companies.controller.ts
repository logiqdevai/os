import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { sendCsv } from '../common/send-csv';
import { CrmCompaniesService } from './companies.service';
import { AssignOwnerDto, CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';
import { CompanyQuery, CompanyQuerySchema, LookupQuery, LookupQuerySchema } from './dto/company-query.schema';

@ApiTags('CRM · Companies')
@ApiBearerAuth()
@Controller('crm/companies')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmCompaniesController {
    constructor(private readonly companies: CrmCompaniesService) { }

    @Get()
    @RequirePermission('crm.companies.read')
    @ApiOperation({
        summary: 'List companies',
        description: [
            'Returns a paginated list of companies (prospects, customers, partners, vendors), sorted by name by default. Archived and merged companies are left out; pass `archived=true` to list archived ones.',
            '',
            '`search` matches name, legal name, website and email. Filter by type, lifecycle stage, owner (`me`, `unassigned` or a membership ID), team, branch, country, tag or a custom field value. `order_by` accepts `name`, `created_at`, `updated_at` or `last_activity_at`.',
            '',
            "Each company includes its owner, lifecycle stage, lead source, team, tags, counts of active contacts and open deals, and `open_deals_value`. Without an organization-wide `crm.companies.read` scope you only see companies you own, co-own or manage, of teams or branches in your scope, or shared with you. Money fields are `null` and `financials_hidden` is `true` without `crm.financials.read`.",
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CompanyQuerySchema)) query: CompanyQuery) {
        return this.companies.findAll(ctx, query);
    }

    @Get('lookup')
    @RequirePermission('crm.companies.read')
    @ApiOperation({
        summary: 'Look up companies',
        description: 'Lightweight search for choosing a customer, for example when linking a project, proposal or invoice. Returns up to `limit` active companies in your scope, sorted by name, with `id`, `name`, `type`, `website`, `country` and `currency`. `search` matches name or website; `type` restricts company types.',
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: LookupQuery) {
        return this.companies.search(ctx, query);
    }

    @Get('duplicates')
    @RequireAnyPermission('crm.companies.create', 'crm.companies.update')
    @ApiOperation({
        summary: 'Find possible duplicate companies',
        description: 'Returns up to five companies that may be the same as the one you are about to create or edit: same name (case-insensitive), or the same domain in website or email (free-mail domains such as gmail.com are ignored). Only companies in your `crm.companies.read` scope are compared. Each match has `match` set to `name` or `domain`. Returns an empty list when no criteria are given.',
    })
    @ApiQuery({ name: 'name', required: false, description: 'Company name to compare.', schema: { type: 'string' } })
    @ApiQuery({ name: 'website', required: false, description: 'Website whose domain to compare.', schema: { type: 'string' } })
    @ApiQuery({ name: 'email', required: false, description: 'Email whose domain to compare (used when no website is given).', schema: { type: 'string' } })
    @ApiQuery({ name: 'exclude_id', required: false, description: 'Company ID to leave out, typically the company being edited.', schema: { type: 'string', format: 'uuid' } })
    duplicates(@CurrentOrg() ctx: OrgContext, @Query() q: { name?: string; website?: string; email?: string; exclude_id?: string }) {
        return this.companies.findDuplicates(ctx, q);
    }

    @Get('export')
    @RequirePermission('crm.companies.export')
    @ApiOperation({
        summary: 'Export companies as CSV',
        description: [
            'Downloads the companies matching the same filters as the list (up to 10,000, by name) as a UTF-8 CSV file. Columns: ID, name, legal name, type, lifecycle stage, industry, website, email, phone, country, VAT number, owner, contact and open deal counts, annual revenue and currency (only with `crm.financials.read`), created date, then one column per active custom field.',
            '',
            'The file name is in `Content-Disposition` and the row count in `X-Record-Count`. Records a `crm.records.exported` audit event and publishes the event of the same name.',
        ].join('\n'),
    })
    @ApiProduces('text/csv')
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CompanyQuerySchema)) query: CompanyQuery, @Res() res: Response) {
        sendCsv(res, await this.companies.export(ctx, query));
    }

    @Get(':id')
    @RequirePermission('crm.companies.read')
    @ApiOperation({
        summary: 'Get a company',
        description: [
            'Returns one company with its owner, account manager, lifecycle stage, lead source, team, parent and child companies, branch relationships, tags and `custom_fields`. Merged companies are returned too, with `merged_into` pointing to the survivor.',
            '',
            '`summary` gives the customer overview: active contacts, planned activities, the last completed activity, and counts of open, won and lost deals with open and won values. Each count is limited to your scope for that record type (`crm.contacts.read`, `crm.activities.read`, `crm.deals.read`); values need `crm.financials.read`. Answers `404` `company_not_found` when it does not exist or is outside your scope.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.companies.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.companies.create')
    @ApiOperation({
        summary: 'Create a company',
        description: [
            'Creates a company owned by `owner_membership_id`, or by you when omitted. The lifecycle stage defaults to the default stage and is recorded in the lifecycle history; type `CUSTOMER` sets `customer_since`.',
            '',
            'Setting `owner_membership_id` or `account_manager_membership_id` to someone other than you needs `crm.companies.assign`.',
            '',
            'Before creating, the API looks for companies (in your `crm.companies.read` scope) with the same name or domain. If any are found it answers `409` with code `possible_duplicates` and the matches in `duplicates`; send the request again with `allow_duplicate: true` to create it anyway.',
            '',
            'When your `crm.companies.create` permission is limited to branches or teams, the company must be placed in one of them (`branch_id` or `team_id`; filled in when you have only one). Custom field values go in `custom_fields`. Records a `crm.company.created` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `403` `out_of_scope`; `403` `permission_denied` (assigning without `crm.companies.assign`); `400` `branch_required` or `team_required`; `404` `reference_not_found`; `400` `custom_field_unknown` or `custom_field_invalid`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCompanyDto) {
        return this.companies.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.companies.update')
    @ApiOperation({
        summary: 'Update a company',
        description: [
            'Updates the fields you send. Changing the owner or account manager needs `crm.companies.assign`. A new lifecycle stage is added to the lifecycle history and publishes `crm.company.lifecycle_changed`; becoming `CUSTOMER` for the first time sets `customer_since`; `branch_id` adds or marks the owning branch.',
            '',
            'Records a `crm.company.updated` audit event and publishes the event of the same name (plus `crm.company.assigned` on an owner change).',
            '',
            '**Errors.** `404` `company_not_found` outside your `crm.companies.update` scope; `409` `company_cycle` when the company is set as its own parent; `403` `permission_denied`; `404` `reference_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCompanyDto) {
        return this.companies.update(ctx, id, dto);
    }

    @Post(':id/assign')
    @RequirePermission('crm.companies.assign')
    @ApiOperation({
        summary: 'Assign a company',
        description: 'Sets the owner of the company to `owner_membership_id`. The company must be in your `crm.companies.assign` scope. Records a `crm.company.assigned` audit event and publishes the event of the same name, which notifies the new owner.',
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignOwnerDto) {
        return this.companies.assign(ctx, id, dto.owner_membership_id);
    }

    @Post(':id/archive')
    @RequirePermission('crm.companies.archive')
    @ApiOperation({
        summary: 'Archive a company',
        description: 'Archives the company: it leaves lists and pickers but keeps all its data and links, and can be restored at any time. Use this instead of deleting a company that has deals. Returns the company; `annual_revenue` and `partner_commission_percent` are `null` (with `financials_hidden: true`) without `crm.financials.read`. Records a `crm.company.archived` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.companies.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('crm.companies.archive')
    @ApiOperation({
        summary: 'Restore a company',
        description: 'Unarchives the company so it appears in lists and pickers again. Returns the company, with money fields hidden as in archive. Records a `crm.company.restored` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.companies.restore(ctx, id);
    }

    @Delete(':id')
    @RequirePermission('crm.companies.delete')
    @ApiOperation({
        summary: 'Delete a company',
        description: "Moves the company to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored from the trash until `purge_at` (the organization's retention period). Records an audit event and publishes `crm.company.trashed`. Answers `409` `company_has_deals` when any deal is linked to the company; archive it instead.",
    })
    @ApiParam({ name: 'id', description: 'ID of the company (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.companies.remove(ctx, id);
    }
}
