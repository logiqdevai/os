import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmCustomFieldsService } from './custom-fields.service';
import { CreateCustomFieldSchema, CreateFieldGroupSchema, CustomFieldQuerySchema, ReorderFieldsSchema, UpdateCustomFieldSchema, UpdateFieldGroupSchema } from './dto/custom-field.dto';

const MANAGE = 'platform.custom_fields.manage';
/** Same readers as GET /custom-fields (any CRM record read key, or the manage key). */
const OTHER_READERS = ['crm.contacts.read', 'crm.leads.read', 'crm.deals.read', MANAGE];

/** MCP tools for custom field definitions. Values are set with each record's create/update tool (`custom_fields`). */
@Injectable()
export class CrmCustomFieldsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly fields: CrmCustomFieldsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.CRM, resource_type: 'custom_field_definition' };
        this.registry.registerMany([
            {
                ...base, name: 'platform_custom_fields_list', permission: 'crm.companies.read',
                description: 'Custom field definitions (key, label, type, options, required) for CRM_COMPANY | CRM_CONTACT | CRM_LEAD | CRM_DEAL. Set values with the record tools via custom_fields: { <key>: value }.',
                input: CustomFieldQuerySchema,
                handler: (ctx, args) => this.fields.findAll(ctx, args),
            },
            {
                ...base, name: 'platform_custom_fields_create', permission: 'platform.custom_fields.manage', sensitive: true,
                description: 'Create a custom field. key = immutable snake_case id; type TEXT|LONG_TEXT|NUMBER|DECIMAL|CURRENCY|PERCENTAGE|BOOLEAN|DATE|DATETIME|EMAIL|PHONE|URL|DROPDOWN|MULTI_SELECT|RADIO|USER; options [{value,label}] for DROPDOWN/MULTI_SELECT/RADIO.',
                input: CreateCustomFieldSchema,
                handler: (ctx, args) => this.fields.create(ctx, args),
            },
            {
                ...base, name: 'platform_custom_fields_update', permission: 'platform.custom_fields.manage', sensitive: true,
                description: 'Update a custom field by id (label, options, required, entity types, group). The type is locked once values exist.',
                input: UpdateCustomFieldSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.fields.update(ctx, id, dto),
            },
            {
                ...base, name: 'platform_custom_fields_archive', permission: 'platform.custom_fields.manage', sensitive: true,
                description: 'Archive a custom field (values are kept but hidden from forms, filters and exports).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.fields.archive(ctx, args.id, true),
            },
            {
                ...base, name: 'platform_custom_fields_restore', permission: 'platform.custom_fields.manage', sensitive: true,
                description: 'Restore an archived custom field (back on forms, filters and exports with its kept values).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.fields.archive(ctx, args.id, false),
            },
            {
                ...base, name: 'platform_custom_fields_get', permission: 'crm.companies.read', any_permissions: OTHER_READERS,
                description: 'Get one custom field definition, archived or not, with its group and usage_count (records with a value).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.fields.findOne(ctx, args.id),
            },
            {
                ...base, name: 'platform_custom_fields_reorder', permission: MANAGE, sensitive: true,
                description: 'Set the display order of custom fields: ids in the new order (fields not listed keep their position).',
                input: ReorderFieldsSchema,
                handler: (ctx, args) => this.fields.reorder(ctx, args.ids),
            },
            {
                ...base, name: 'platform_custom_fields_delete', permission: MANAGE, sensitive: true,
                description: 'Permanently delete a custom field that no record uses (fails with custom_field_in_use otherwise; archive it instead with platform_custom_fields_archive).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.fields.remove(ctx, args.id),
            },
            {
                ...base, resource_type: 'custom_field_group', name: 'platform_custom_field_groups_list', permission: 'crm.companies.read', any_permissions: OTHER_READERS,
                description: 'Field groups (form sections) of custom fields, sorted by position, with the number of active fields in each. Set group_id on a field with platform_custom_fields_update.',
                input: z.object({}),
                handler: (ctx) => this.fields.groups(ctx),
            },
            {
                ...base, resource_type: 'custom_field_group', name: 'platform_custom_field_groups_create', permission: MANAGE, sensitive: true,
                description: 'Create a field group (name unique, optional description and sort_order).',
                input: CreateFieldGroupSchema,
                handler: (ctx, args) => this.fields.createGroup(ctx, args),
            },
            {
                ...base, resource_type: 'custom_field_group', name: 'platform_custom_field_groups_update', permission: MANAGE, sensitive: true,
                description: 'Rename a field group or change its description or position.',
                input: UpdateFieldGroupSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.fields.updateGroup(ctx, id, dto),
            },
            {
                ...base, resource_type: 'custom_field_group', name: 'platform_custom_field_groups_delete', permission: MANAGE, sensitive: true,
                description: 'Permanently delete a field group; its fields and values are kept and become ungrouped.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.fields.removeGroup(ctx, args.id),
            },
        ]);
    }
}
