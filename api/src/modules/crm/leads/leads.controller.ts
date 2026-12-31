import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { sendCsv } from '../common/send-csv';
import { AssignOwnerDto } from '../companies/dto/company.dto';
import { CrmLeadsService } from './leads.service';
import { ConvertLeadDto, CreateLeadDto, LeadQuery, LeadQuerySchema, LeadStatusDto, UpdateLeadDto } from './dto/lead.dto';

@ApiTags('CRM · Leads')
@ApiBearerAuth()
@Controller('crm/leads')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmLeadsController {
    constructor(private readonly leads: CrmLeadsService) { }

    @Get()
    @RequirePermission('crm.leads.read')
    @ApiOperation({
        summary: 'List leads',
        description: [
            'Returns a paginated list of leads, newest first by default. By default only open leads are listed (not converted and not in a lost status); use `state` for converted, lost or all leads, and `archived=true` for archived ones. Merged leads are never listed.',
            '',
            '`search` matches name, company name, contact name and email. Filter by status, source, owner (`me`, `unassigned` or a membership ID), branch, tag or a custom field value. `order_by` accepts `name`, `created_at`, `lead_score`, `manual_score`, `next_follow_up_at` or `last_activity_at`.',
            '',
            'Each lead includes its status, source, owner, linked company and contact, and tags. Without an organization-wide `crm.leads.read` scope you only see leads you own or co-own, of branches in your scope, or shared with you. `estimated_value` is `null` and `financials_hidden` is `true` without `crm.financials.read`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeadQuerySchema)) query: LeadQuery) {
        return this.leads.findAll(ctx, query);
    }

    @Get('duplicates')
    @RequireAnyPermission('crm.leads.create', 'crm.leads.update')
    @ApiOperation({
        summary: 'Find leads with the same email',
        description: 'Returns up to five leads whose email matches `email` (case-insensitive), including converted and archived ones, among the leads in your `crm.leads.read` scope, with `id`, `name`, `email`, `converted_at` and `archived_at`. Use it to warn about duplicates before creating or editing a lead. Returns an empty list when `email` is missing.',
    })
    @ApiQuery({ name: 'email', required: false, description: 'Email address to look for.', schema: { type: 'string' } })
    @ApiQuery({ name: 'exclude_id', required: false, description: 'Lead ID to leave out, typically the lead being edited.', schema: { type: 'string', format: 'uuid' } })
    duplicates(@CurrentOrg() ctx: OrgContext, @Query() q: { email?: string; exclude_id?: string }) {
        return this.leads.findDuplicates(ctx, q);
    }

    @Get('export')
    @RequirePermission('crm.leads.export')
    @ApiOperation({
        summary: 'Export leads as CSV',
        description: [
            'Downloads the leads matching the same filters as the list (up to 10,000, newest first) as a UTF-8 CSV file. Columns: ID, name, company, contact, email, phone, status, source, owner, score, estimated value and currency (only with `crm.financials.read`), created and converted dates, then one column per active custom field.',
            '',
            'The file name is in `Content-Disposition` and the row count in `X-Record-Count`. Records a `crm.records.exported` audit event and publishes the event of the same name.',
        ].join('\n'),
    })
    @ApiProduces('text/csv')
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeadQuerySchema)) query: LeadQuery, @Res() res: Response) {
        sendCsv(res, await this.leads.export(ctx, query));
    }

    @Get(':id')
    @RequirePermission('crm.leads.read')
    @ApiOperation({
        summary: 'Get a lead',
        description: 'Returns one lead with its status, source, owner, branch, linked company and contact, loss reason, the records it was converted into, tags and `custom_fields`. Answers `404` `lead_not_found` when it does not exist or is outside your scope.',
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.leads.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.leads.create')
    @ApiOperation({
        summary: 'Create a lead',
        description: [
            'Creates a lead: a potential customer or opportunity that is not yet qualified. The status defaults to the default lead status. When no owner is given, lead assignment rules pick one (falling back to you), and scoring rules compute `lead_score`.',
            '',
            'Before creating, the API looks for leads with the same email. If any exist it answers `409` with code `possible_duplicates` and the matches in `duplicates`; send the request again with `allow_duplicate: true` to create it anyway.',
            '',
            'Custom field values go in `custom_fields`, keyed by field key. Records a `crm.lead.created` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `403` `permission_denied` when assigning someone else without `crm.leads.assign`; `404` `reference_not_found` for an unknown linked ID; `400` `custom_field_unknown` or `custom_field_invalid`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateLeadDto) {
        return this.leads.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.leads.update')
    @ApiOperation({
        summary: 'Update a lead',
        description: [
            'Updates the fields you send and recomputes the lead score. Changing the owner needs `crm.leads.assign` and publishes `crm.lead.assigned`. Records a `crm.lead.updated` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `400` `use_convert` when setting a converted status (use the convert endpoint); `400` `lost_reason_required` when setting a lost status (use the status endpoint); `404` `lead_not_found` outside your `crm.leads.update` scope; `403` `permission_denied`; `404` `reference_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLeadDto) {
        return this.leads.update(ctx, id, dto);
    }

    @Post(':id/status')
    @RequirePermission('crm.leads.update')
    @ApiOperation({
        summary: 'Change the lead status',
        description: [
            'Moves a lead to another status and returns the full lead. Moving it to a lost status needs `lost_reason_id`; moving it to any other status clears the loss reason.',
            '',
            'Records a `crm.lead.status_changed` audit event (or `crm.lead.lost`) and publishes the event of the same name.',
            '',
            '**Errors.** `400` `use_convert` for the converted status; `400` `lost_reason_required`; `404` `reference_not_found` for an unknown status or loss reason; `404` `lead_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    status(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LeadStatusDto) {
        return this.leads.setStatus(ctx, id, dto);
    }

    @Post(':id/assign')
    @RequirePermission('crm.leads.assign')
    @ApiOperation({
        summary: 'Assign a lead',
        description: 'Sets the owner of the lead to `owner_membership_id`. The lead must be in your `crm.leads.assign` scope. Records a `crm.lead.assigned` audit event and publishes the event of the same name, which notifies the new owner. Answers `404` `lead_not_found` or `404` `reference_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignOwnerDto) {
        return this.leads.assign(ctx, id, dto.owner_membership_id);
    }

    @Get(':id/convert-preview')
    @RequirePermission('crm.leads.convert')
    @ApiOperation({
        summary: 'Preview a lead conversion',
        description: [
            'Prepares the conversion of a lead. Returns the `lead`, existing companies and contacts that may be the same (`company_matches`, `contact_matches`; the linked records when the lead already has them), suggested values for the new company, contact and deal (`defaults`, using the default pipeline and its first open stage), and which records you may create (`allowed`).',
            '',
            'Answers `409` `lead_converted` when the lead was already converted.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    convertPreview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.leads.convertPreview(ctx, id);
    }

    @Post(':id/convert')
    @RequirePermission('crm.leads.convert')
    @ApiOperation({
        summary: 'Convert a lead',
        description: [
            'Turns a qualified lead into customer records in one transaction: links or creates a company and a contact, optionally creates a deal in a pipeline, and marks the lead converted (converted status, `converted_at` and links to the new records). Creating each record needs its create permission (`crm.companies.create`, `crm.contacts.create`, `crm.deals.create`).',
            '',
            "History follows: the lead's activities are linked to the new records, its notes are copied to the deal (or the company), and shared custom field values carry over. With `create_billing_profile: true` the company's billing profile is created too.",
            '',
            'Returns `{ lead_id, company_id, contact_id, deal_id, billing_profile_id }`. Records a `crm.lead.converted` audit event and publishes `crm.lead.converted`, plus `crm.company.created`, `crm.contact.created` and `crm.deal.created` for new records.',
            '',
            '**Errors.** `409` `lead_converted`; `403` `permission_denied`; `400` `billing_profile_needs_company`; `400` `stage_not_in_pipeline`; `404` `reference_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    convert(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertLeadDto) {
        return this.leads.convert(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('crm.leads.archive')
    @ApiOperation({
        summary: 'Archive a lead',
        description: 'Archives the lead: it leaves the default lists but keeps its data and can be restored at any time. Records a `crm.lead.archived` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.leads.archive(ctx, id, true);
    }

    @Post(':id/restore')
    @RequirePermission('crm.leads.archive')
    @ApiOperation({
        summary: 'Restore a lead',
        description: 'Unarchives the lead so it appears in the default lists again. Records a `crm.lead.restored` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.leads.archive(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('crm.leads.delete')
    @ApiOperation({
        summary: 'Delete a lead',
        description: "Moves the lead to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored from the trash until `purge_at` (the organization's retention period); after that it is deleted for good with its notes, tags and custom field values. Records an audit event and publishes `crm.lead.trashed`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the lead (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.leads.remove(ctx, id);
    }
}
