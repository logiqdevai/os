import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmNotesService } from './notes/notes.service';
import { CreateNoteSchema, NoteQuerySchema, UpdateNoteSchema } from './notes/dto/note.dto';
import { CrmSettingsService } from './settings/settings.service';
import { CreateSettingItemSchema, ReorderSettingSchema, SettingKindSchema, UpdateSettingItemSchema } from './settings/dto/setting.dto';
import { CrmPipelinesService } from './pipelines/pipelines.service';
import { CreatePipelineSchema, ReplaceStagesSchema, UpdatePipelineSchema } from './pipelines/dto/pipeline.dto';
import { CrmInsightsService } from './insights/insights.service';
import { DashboardQuerySchema, ForecastQuerySchema } from './insights/dto/insights-query.schema';

/** Notes are edited with the update key of the record type they are on (same rule as REST). */
const NOTE_UPDATE_KEYS = ['crm.companies.update', 'crm.contacts.update', 'crm.leads.update'];

/** MCP tools for CRM configuration, notes, dashboards and forecast (same services as REST). */
@Injectable()
export class CrmMiscMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly notes: CrmNotesService,
        private readonly settings: CrmSettingsService,
        private readonly pipelines: CrmPipelinesService,
        private readonly insights: CrmInsightsService,
    ) { }

    onModuleInit() {
        const m = ModuleKey.CRM;
        this.registry.registerMany([
            {
                name: 'crm_pipelines_list', module: m, resource_type: 'crm_pipeline', permission: 'crm.deals.read',
                description: 'List pipelines with their ordered stages (ids, probabilities, won/lost flags). Needed to pick stage_id for deals.',
                input: z.object({}),
                handler: (ctx) => this.pipelines.findAll(ctx),
            },
            {
                name: 'crm_pipelines_manage', module: m, resource_type: 'crm_pipeline', permission: 'crm.pipelines.manage', sensitive: true,
                description: 'Create a pipeline (the standard 8 stages are used when stages are omitted; exactly one won and one lost stage).',
                input: CreatePipelineSchema,
                handler: (ctx, args) => this.pipelines.create(ctx, args),
            },
            {
                name: 'crm_settings_list', module: m, resource_type: 'crm_settings', permission: 'crm.leads.read',
                description: 'Lead sources, lead statuses, lifecycle stages, loss reasons and deal types (ids for lead/deal fields).',
                input: z.object({}),
                handler: (ctx) => this.settings.all(ctx),
            },
            {
                name: 'crm_members_list', module: m, resource_type: 'membership', permission: 'crm.deals.read',
                description: 'Active members (membership ids) for owner and assignee fields.',
                input: z.object({ search: z.string().optional() }),
                handler: (ctx, args) => this.settings.members(ctx, args.search),
            },
            {
                name: 'crm_notes_list', module: m, resource_type: 'crm_note', permission: 'crm.deals.read',
                description: 'Notes of a company, contact, lead or deal (private notes only with crm.notes.private.read).',
                input: NoteQuerySchema,
                handler: (ctx, args) => this.notes.findAll(ctx, args),
            },
            {
                name: 'crm_notes_create', module: m, resource_type: 'crm_note', permission: 'crm.deals.update',
                description: 'Add a markdown note to a company, contact, lead or deal (needs that record type update key).',
                input: CreateNoteSchema,
                handler: (ctx, args) => this.notes.create(ctx, args),
            },
            {
                name: 'crm_dashboards_read', module: m, resource_type: 'crm_dashboard', permission: 'crm.dashboards.read',
                description: 'CRM KPIs: open deals, pipeline and weighted value, won this month, win rate, lead conversion, stage breakdown, deals closing soon.',
                input: DashboardQuerySchema,
                handler: (ctx, args) => this.insights.dashboard(ctx, args),
            },
            {
                name: 'crm_forecast_read', module: m, resource_type: 'crm_forecast', permission: 'crm.forecast.read',
                description: 'Forecast: open deals by expected close month with total, weighted, commit and best-case values.',
                input: ForecastQuerySchema,
                handler: (ctx, args) => this.insights.forecast(ctx, args),
            },
            {
                name: 'crm_notes_update', module: m, resource_type: 'crm_note', permission: 'crm.deals.update', any_permissions: NOTE_UPDATE_KEYS,
                description: 'Edit a CRM note by id (body, is_private, pinned, mentions). Needs the update key of the record type the note is on; the previous text is kept in the edit history.',
                input: UpdateNoteSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.notes.update(ctx, id, dto),
            },
            {
                name: 'crm_notes_delete', module: m, resource_type: 'crm_note', permission: 'crm.deals.update', any_permissions: NOTE_UPDATE_KEYS, sensitive: true,
                description: 'Delete a CRM note by id (needs the update key of the record type the note is on).',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.notes.remove(ctx, args.id),
            },
            {
                name: 'crm_pipelines_get', module: m, resource_type: 'crm_pipeline', permission: 'crm.deals.read', any_permissions: ['crm.pipelines.manage'],
                description: 'Get one pipeline, archived or not, with its ordered stages (ids, probability, forecast category, won/lost flags, stale limit, color) and its team.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.pipelines.findOne(ctx, args.id),
            },
            {
                name: 'crm_pipelines_update', module: m, resource_type: 'crm_pipeline', permission: 'crm.pipelines.manage', sensitive: true,
                description: 'Update a pipeline by id (name, description, currency, team, is_default, win_on_proposal_accept, customer_on_proposal_accept). Sending stages replaces the stage list like crm_pipelines_set_stages.',
                input: UpdatePipelineSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.pipelines.update(ctx, id, dto),
            },
            {
                name: 'crm_pipelines_set_stages', module: m, resource_type: 'crm_pipeline', permission: 'crm.pipelines.manage', sensitive: true,
                description: 'Replace the whole ordered stage list of a pipeline (at least 3: one won, one lost, one or more open). Keep a stage by sending its id (read them with crm_pipelines_get); stages left out are deleted.',
                input: ReplaceStagesSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.pipelines.replaceStages(ctx, args.id, args.stages),
            },
            {
                name: 'crm_pipelines_archive', module: m, resource_type: 'crm_pipeline', permission: 'crm.pipelines.manage', sensitive: true,
                description: 'Archive a pipeline (hidden from lists and pickers; closed deals keep it). Not allowed for the default pipeline or while it holds open deals. Restore with crm_pipelines_restore.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.pipelines.archive(ctx, args.id),
            },
            {
                name: 'crm_pipelines_restore', module: m, resource_type: 'crm_pipeline', permission: 'crm.pipelines.manage',
                description: 'Restore an archived pipeline.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.pipelines.restore(ctx, args.id),
            },
            {
                name: 'crm_settings_create', module: m, resource_type: 'crm_settings', permission: 'crm.settings.manage',
                description: 'Add an option to a CRM list: kind lead-sources | lead-statuses | lifecycle-stages | loss-reasons | deal-types. Flags apply to their own kind only (color, is_converted, is_lost for statuses; is_customer for lifecycle stages; applies_to for loss reasons).',
                input: CreateSettingItemSchema.extend({ kind: SettingKindSchema }),
                handler: (ctx, { kind, ...dto }) => this.settings.create(ctx, kind, dto),
            },
            {
                name: 'crm_settings_update', module: m, resource_type: 'crm_settings', permission: 'crm.settings.manage',
                description: 'Update an option of a CRM list by kind and id (ids from crm_settings_list).',
                input: UpdateSettingItemSchema.extend({ kind: SettingKindSchema, id: z.string().uuid() }),
                handler: (ctx, { kind, id, ...dto }) => this.settings.update(ctx, kind, id, dto),
            },
            {
                name: 'crm_settings_reorder', module: m, resource_type: 'crm_settings', permission: 'crm.settings.manage',
                description: 'Set the order of the options of one CRM list: ids in the new order.',
                input: ReorderSettingSchema.extend({ kind: SettingKindSchema }),
                handler: (ctx, args) => this.settings.reorder(ctx, args.kind, args.ids),
            },
            {
                name: 'crm_settings_archive', module: m, resource_type: 'crm_settings', permission: 'crm.settings.manage',
                description: 'Archive an option of a CRM list: hidden from pickers, records that use it keep it. The default option cannot be archived.',
                input: z.object({ kind: SettingKindSchema, id: z.string().uuid() }),
                handler: (ctx, args) => this.settings.archive(ctx, args.kind, args.id, true),
            },
            {
                name: 'crm_settings_restore', module: m, resource_type: 'crm_settings', permission: 'crm.settings.manage',
                description: 'Restore an archived option of a CRM list.',
                input: z.object({ kind: SettingKindSchema, id: z.string().uuid() }),
                handler: (ctx, args) => this.settings.archive(ctx, args.kind, args.id, false),
            },
        ]);
    }
}
