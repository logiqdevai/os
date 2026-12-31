import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CrmCustomFieldsService } from './custom-fields.service';
import {
    CreateCustomFieldInput, CreateCustomFieldSchema, CreateFieldGroupInput, CreateFieldGroupSchema, CustomFieldQuery, CustomFieldQuerySchema,
    ReorderFieldsSchema, UpdateCustomFieldInput, UpdateCustomFieldSchema, UpdateFieldGroupInput, UpdateFieldGroupSchema,
} from './dto/custom-field.dto';

const MANAGE = 'platform.custom_fields.manage';
/** Forms and detail pages of every CRM record type need the definitions. */
const READERS = ['crm.companies.read', 'crm.contacts.read', 'crm.leads.read', 'crm.deals.read', MANAGE];

/** 02 §24–26 — custom field definitions (values are written through each record's create/update endpoint). */
@ApiTags('Platform · Custom fields')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmCustomFieldsController {
    constructor(private readonly fields: CrmCustomFieldsService) { }

    @Get('custom-fields')
    @RequireAnyPermission(...READERS)
    @ApiOperation({
        summary: 'List custom fields',
        description: [
            "Returns the organization's custom field definitions, sorted by position, then label. Each definition includes its `key`, type, record types, options, validation, group and `usage_count` (records with a value).",
            '',
            'Use the definitions to build forms and to read `custom_fields` on companies, contacts, leads and deals. Values are written through the create and update endpoints of each record, keyed by field `key`. Archived fields are left out unless `include_archived=true`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CustomFieldQuerySchema)) query: CustomFieldQuery) {
        return this.fields.findAll(ctx, query);
    }

    @Get('custom-field-groups')
    @RequireAnyPermission(...READERS)
    @ApiOperation({
        summary: 'List field groups',
        description: 'Returns the field groups that organize custom fields into sections on forms, sorted by position, then name, with the number of active fields in each.',
    })
    groups(@CurrentOrg() ctx: OrgContext) {
        return this.fields.groups(ctx);
    }

    @Post('custom-field-groups')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Create a field group',
        description: 'Creates a section for grouping custom fields. Records a `custom_field_group.created` audit event. Answers `409` `custom_field_group_taken` when a group with the same name (case-insensitive) exists.',
    })
    createGroup(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateFieldGroupSchema)) dto: CreateFieldGroupInput) {
        return this.fields.createGroup(ctx, dto);
    }

    @Patch('custom-field-groups/:id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Update a field group',
        description: 'Renames a field group, changes its description or position. Records a `custom_field_group.updated` audit event. Answers `404` `custom_field_group_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the field group (UUID).' })
    updateGroup(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateFieldGroupSchema)) dto: UpdateFieldGroupInput) {
        return this.fields.updateGroup(ctx, id, dto);
    }

    @Delete('custom-field-groups/:id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Delete a field group',
        description: 'Permanently deletes the group and returns `{ success: true }`. Its fields and their values are kept and become ungrouped. Records a `custom_field_group.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the field group (UUID).' })
    removeGroup(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.fields.removeGroup(ctx, id);
    }

    @Put('custom-fields/order')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Reorder custom fields',
        description: 'Sets the display order of the listed fields in the order given and returns `{ success: true }`. Fields not listed keep their position. Records a `custom_field.reordered` audit event. Answers `404` `reference_not_found` when an ID is unknown.',
    })
    reorder(@CurrentOrg() ctx: OrgContext, @Body(ZBody(ReorderFieldsSchema)) dto: { ids: string[] }) {
        return this.fields.reorder(ctx, dto.ids);
    }

    @Get('custom-fields/:id')
    @RequireAnyPermission(...READERS)
    @ApiOperation({
        summary: 'Get a custom field',
        description: 'Returns one definition, archived or not, with its group and `usage_count` (the number of records with a value). Answers `404` `custom_field_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the custom field (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.fields.findOne(ctx, id);
    }

    @Post('custom-fields')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Create a custom field',
        description: [
            'Defines a new field for companies, contacts, leads or deals. `key` is the permanent API identifier used in `custom_fields` on records; `label`, options and rules can change later.',
            '',
            'Records a `custom_field.created` audit event and publishes `platform.custom_field.created`.',
            '',
            '**Errors.** `409` `custom_field_key_taken`; `400` `options_required` or `options_duplicate` for choice types; `400` `custom_field_invalid` for an invalid `default_value`; `404` `reference_not_found` for an unknown group.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateCustomFieldSchema)) dto: CreateCustomFieldInput) {
        return this.fields.create(ctx, dto);
    }

    @Patch('custom-fields/:id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Update a custom field',
        description: [
            'Changes the label, description, type, record types, group, options, default, validation or flags. The `key` never changes. Existing values are not revalidated.',
            '',
            'Records a `custom_field.updated` audit event and publishes `platform.custom_field.updated`.',
            '',
            '**Errors.** `409` `custom_field_type_locked` when changing the type while records have a value; `409` `custom_field_option_in_use` when removing an option still used; `400` `options_required`, `options_duplicate` or `custom_field_invalid`; `404` `custom_field_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the custom field (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateCustomFieldSchema)) dto: UpdateCustomFieldInput) {
        return this.fields.update(ctx, id, dto);
    }

    @Post('custom-fields/:id/archive')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Archive a custom field',
        description: 'Hides the field from forms, filters and exports while keeping every stored value. Restore it at any time. Records a `custom_field.archived` audit event and publishes `platform.custom_field.archived`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the custom field (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.fields.archive(ctx, id, true);
    }

    @Post('custom-fields/:id/restore')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Restore a custom field',
        description: 'Brings an archived field back with its stored values. Records a `custom_field.restored` audit event and publishes `platform.custom_field.restored`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the custom field (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.fields.archive(ctx, id, false);
    }

    @Delete('custom-fields/:id')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Delete a custom field',
        description: 'Permanently deletes a field that no record uses and returns `{ success: true }`. Records a `custom_field.deleted` audit event. Answers `409` `custom_field_in_use` when any record has a value; archive the field instead.',
    })
    @ApiParam({ name: 'id', description: 'ID of the custom field (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.fields.remove(ctx, id);
    }
}
