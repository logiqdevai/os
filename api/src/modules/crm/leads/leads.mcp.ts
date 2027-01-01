import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmLeadsService } from './leads.service';
import { ConvertLeadSchema, CreateLeadSchema, LeadDuplicatesQuerySchema, LeadQuerySchema, LeadStatusSchema, UpdateLeadSchema } from './dto/lead.dto';

@Injectable()
export class CrmLeadsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly leads: CrmLeadsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.CRM, resource_type: 'crm_lead' };
        this.registry.registerMany([
            {
                ...base, name: 'crm_leads_list', permission: 'crm.leads.read',
                description: 'List leads (state open|converted|lost|all; search by name/company/email; filter by status_id, lead_source_id, owner "me").',
                input: LeadQuerySchema,
                handler: (ctx, args) => this.leads.findAll(ctx, args),
            },
            {
                ...base, name: 'crm_leads_get', permission: 'crm.leads.read',
                description: 'Get one lead with status, source, owner and conversion links.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.findOne(ctx, args.id),
            },
            {
                ...base, name: 'crm_leads_create', permission: 'crm.leads.create',
                description: 'Create a lead. Fails with possible_duplicates on an existing email unless allow_duplicate is true.',
                input: CreateLeadSchema,
                handler: (ctx, args) => this.leads.create(ctx, args),
            },
            {
                ...base, name: 'crm_leads_update', permission: 'crm.leads.update',
                description: 'Update lead fields by id.',
                input: UpdateLeadSchema,
                handler: (ctx, { id, ...dto }) => this.leads.update(ctx, id, dto),
            },
            {
                ...base, name: 'crm_leads_convert', permission: 'crm.leads.convert', sensitive: true,
                description: 'Convert a lead: company {existing_id | new{...}}, contact {existing_id | new{...}}, optional deal {name, value, pipeline_id, stage_id}. Needs the create key of each new record.',
                input: ConvertLeadSchema,
                handler: (ctx, { id, ...dto }) => this.leads.convert(ctx, id, dto),
            },
            {
                ...base, name: 'crm_leads_convert_preview', permission: 'crm.leads.convert',
                description: 'Before crm_leads_convert: company_matches and contact_matches (linked records or possible duplicates), suggested defaults for the new company, contact and deal, and which records you may create (allowed).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.convertPreview(ctx, args.id),
            },
            {
                ...base, name: 'crm_leads_set_status', permission: 'crm.leads.update',
                description: 'Change the status of a lead (status_id from crm_settings_list; not the converted status). A lost status needs lost_reason_id.',
                input: LeadStatusSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.leads.setStatus(ctx, id, dto),
            },
            {
                ...base, name: 'crm_leads_assign', permission: 'crm.leads.assign',
                description: 'Change the owner of a lead.',
                input: z.object({ id: z.string().uuid(), owner_membership_id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.assign(ctx, args.id, args.owner_membership_id),
            },
            {
                ...base, name: 'crm_leads_duplicates_search', permission: 'crm.leads.create', any_permissions: ['crm.leads.update'],
                description: 'Up to five leads (including converted and archived) with the same email. exclude_id leaves out the lead being edited.',
                input: LeadDuplicatesQuerySchema,
                handler: (ctx, args) => this.leads.findDuplicates(ctx, args),
            },
            {
                ...base, name: 'crm_leads_export', permission: 'crm.leads.export', sensitive: true, read_only: true,
                description: 'Export the leads matching the crm_leads_list filters as CSV text: returns { filename, content, count }.',
                input: LeadQuerySchema,
                handler: (ctx, args) => this.leads.export(ctx, args),
            },
            {
                ...base, name: 'crm_leads_archive', permission: 'crm.leads.archive',
                description: 'Archive a lead (hidden from lists; can be restored with crm_leads_restore).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.archive(ctx, args.id, true),
            },
            {
                ...base, name: 'crm_leads_restore', permission: 'crm.leads.archive',
                description: 'Restore an archived lead.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.archive(ctx, args.id, false),
            },
            {
                ...base, name: 'crm_leads_delete', permission: 'crm.leads.delete', sensitive: true,
                description: 'Move a lead to the CRM trash; it can be restored from the trash (crm_trash_restore) until purge_at.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.leads.remove(ctx, args.id),
            },
        ]);
    }
}
