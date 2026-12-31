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
import { LookupQuery, LookupQuerySchema } from '../companies/dto/company-query.schema';
import { CrmContactsService } from './contacts.service';
import { ContactQuery, ContactQuerySchema, CreateContactDto, UpdateContactDto } from './dto/contact.dto';

@ApiTags('CRM · Contacts')
@ApiBearerAuth()
@Controller('crm/contacts')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmContactsController {
    constructor(private readonly contacts: CrmContactsService) { }

    @Get()
    @RequirePermission('crm.contacts.read')
    @ApiOperation({
        summary: 'List contacts',
        description: [
            'Returns a paginated list of contacts (people at companies), newest first by default. Archived and merged contacts are left out; pass `archived=true` to list archived ones.',
            '',
            '`search` matches first name, last name, email, phone and company name. Filter by company, role, owner (`me`, `unassigned` or a membership ID), lifecycle stage, tag or a custom field value. `order_by` accepts `first_name`, `last_name`, `created_at` or `last_activity_at`.',
            '',
            'Each contact includes its company, owner, lifecycle stage and tags. Without an organization-wide `crm.contacts.read` scope you only see contacts you own or co-own, shared with you, or belonging to companies in your scope.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ContactQuerySchema)) query: ContactQuery) {
        return this.contacts.findAll(ctx, query);
    }

    @Get('lookup')
    @RequirePermission('crm.contacts.read')
    @ApiOperation({
        summary: 'Look up contacts',
        description: 'Lightweight search for choosing a contact, for example as a proposal recipient or project stakeholder. Returns up to `limit` active contacts in your scope, sorted by name, with `id`, `first_name`, `last_name`, `email`, `job_title` and `company`. `search` matches first name, last name or email; `company_id` restricts to one company.',
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: LookupQuery) {
        return this.contacts.search(ctx, query);
    }

    @Get('duplicates')
    @RequireAnyPermission('crm.contacts.create', 'crm.contacts.update')
    @ApiOperation({
        summary: 'Find possible duplicate contacts',
        description: 'Returns up to five contacts that may be the same person: the same email, or the same first and last name (case-insensitive), among the contacts in your `crm.contacts.read` scope. Each match has `match` set to `email` or `name` and includes its company. Returns an empty list when no criteria are given.',
    })
    @ApiQuery({ name: 'email', required: false, description: 'Email address to compare.', schema: { type: 'string' } })
    @ApiQuery({ name: 'first_name', required: false, description: 'First name; compared together with `last_name`.', schema: { type: 'string' } })
    @ApiQuery({ name: 'last_name', required: false, description: 'Last name; compared together with `first_name`.', schema: { type: 'string' } })
    @ApiQuery({ name: 'exclude_id', required: false, description: 'Contact ID to leave out, typically the contact being edited.', schema: { type: 'string', format: 'uuid' } })
    duplicates(@CurrentOrg() ctx: OrgContext, @Query() q: { email?: string; first_name?: string; last_name?: string; exclude_id?: string }) {
        return this.contacts.findDuplicates(ctx, q);
    }

    @Get('export')
    @RequirePermission('crm.contacts.export')
    @ApiOperation({
        summary: 'Export contacts as CSV',
        description: [
            'Downloads the contacts matching the same filters as the list (up to 10,000, newest first) as a UTF-8 CSV file. Columns: ID, first and last name, email, phone, mobile, job title, company, roles (separated by `|`), lifecycle stage, owner, created date, then one column per active custom field.',
            '',
            'The file name is in `Content-Disposition` and the row count in `X-Record-Count`. Records a `crm.records.exported` audit event and publishes the event of the same name.',
        ].join('\n'),
    })
    @ApiProduces('text/csv')
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ContactQuerySchema)) query: ContactQuery, @Res() res: Response) {
        sendCsv(res, await this.contacts.export(ctx, query));
    }

    @Get(':id')
    @RequirePermission('crm.contacts.read')
    @ApiOperation({
        summary: 'Get a contact',
        description: 'Returns one contact with its company, owner, secondary owner, lifecycle stage, lead source, tags and `custom_fields`, plus a `summary` with the number of active deals it is on and its planned activities (each limited to your `crm.deals.read` / `crm.activities.read` scope). Merged contacts are returned too, with `merged_into` pointing to the survivor. Answers `404` `contact_not_found` when it does not exist or is outside your scope.',
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.contacts.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.contacts.create')
    @ApiOperation({
        summary: 'Create a contact',
        description: [
            'Creates a contact person, optionally linked to a company. The contact is owned by `owner_membership_id`, or by you when omitted; making someone else the owner needs `crm.contacts.assign`. A lifecycle stage, when given, is recorded in the lifecycle history.',
            '',
            'Before creating, the API looks for possible duplicates by email and full name. If any are found it answers `409` with code `possible_duplicates` and the matches in `duplicates`; send the request again with `allow_duplicate: true` to create the contact anyway.',
            '',
            'Custom field values go in `custom_fields`, keyed by field key. Records a `crm.contact.created` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `403` `permission_denied` (assigning without `crm.contacts.assign`); `404` `reference_not_found`; `400` `custom_field_unknown` or `custom_field_invalid`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateContactDto) {
        return this.contacts.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.contacts.update')
    @ApiOperation({
        summary: 'Update a contact',
        description: [
            'Updates the fields you send. Changing the owner needs `crm.contacts.assign` and publishes `crm.contact.assigned`; a new lifecycle stage is added to the lifecycle history. Records a `crm.contact.updated` audit event (`crm.contact.consent_changed` when `consent` is sent) and publishes `crm.contact.updated`.',
            '',
            '**Errors.** `404` `contact_not_found` outside your `crm.contacts.update` scope; `403` `permission_denied`; `404` `reference_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateContactDto) {
        return this.contacts.update(ctx, id, dto);
    }

    @Post(':id/assign')
    @RequirePermission('crm.contacts.assign')
    @ApiOperation({
        summary: 'Assign a contact',
        description: 'Sets the owner of the contact to `owner_membership_id`. The contact must be in your `crm.contacts.assign` scope. Records a `crm.contact.assigned` audit event and publishes the event of the same name, which notifies the new owner.',
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignOwnerDto) {
        return this.contacts.assign(ctx, id, dto.owner_membership_id);
    }

    @Post(':id/archive')
    @RequirePermission('crm.contacts.archive')
    @ApiOperation({
        summary: 'Archive a contact',
        description: 'Archives the contact: it leaves lists and pickers but keeps its data and links, and can be restored at any time. Records a `crm.contact.archived` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.contacts.archive(ctx, id, true);
    }

    @Post(':id/restore')
    @RequirePermission('crm.contacts.archive')
    @ApiOperation({
        summary: 'Restore a contact',
        description: 'Unarchives the contact so it appears in lists and pickers again. Records a `crm.contact.restored` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.contacts.archive(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('crm.contacts.delete')
    @ApiOperation({
        summary: 'Delete a contact',
        description: "Moves the contact to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored from the trash until `purge_at` (the organization's retention period); after that it is deleted for good with its notes, tags and custom field values. Records an audit event and publishes `crm.contact.trashed`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the contact (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.contacts.remove(ctx, id);
    }
}
