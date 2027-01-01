import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmDealsService } from './deals.service';
import {
    BoardQuerySchema, ChangeStageSchema, CreateDealSchema, DealContactSchema, DealQuerySchema, LostDealSchema, ReopenDealSchema, ReplaceLineItemsSchema,
    UpdateDealSchema, WonDealSchema,
} from './dto/deal.dto';

@Injectable()
export class CrmDealsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly deals: CrmDealsService) { }

    onModuleInit() {
        const base = { module: ModuleKey.CRM, resource_type: 'crm_deal' };
        this.registry.registerMany([
            {
                ...base, name: 'crm_deals_list', permission: 'crm.deals.read',
                description: 'List deals (search by name/company; filter by pipeline_id, stage_id, status OPEN|WON|LOST|ABANDONED, owner "me", company_id, contact_id, close_from/close_to YYYY-MM-DD). Money fields are null without crm.financials.read.',
                input: DealQuerySchema,
                handler: (ctx, args) => this.deals.findAll(ctx, args),
            },
            {
                ...base, name: 'crm_deals_board', permission: 'crm.deals.read',
                description: 'Pipeline board: every stage with its deals, count, total and weighted value.',
                input: BoardQuerySchema,
                handler: (ctx, args) => this.deals.board(ctx, args),
            },
            {
                ...base, name: 'crm_deals_get', permission: 'crm.deals.read',
                description: 'Get one deal with pipeline stages, contacts, line items and stage history.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.findOne(ctx, args.id),
            },
            {
                ...base, name: 'crm_deals_create', permission: 'crm.deals.create',
                description: 'Create a deal. Defaults: default pipeline, its first stage, the caller as owner, the pipeline currency.',
                input: CreateDealSchema,
                handler: (ctx, args) => this.deals.create(ctx, args),
            },
            {
                ...base, name: 'crm_deals_update', permission: 'crm.deals.update',
                description: 'Update deal fields by id (name, company, contact, value, close date, next step…). Use crm_deals_change_stage for stages.',
                input: UpdateDealSchema,
                handler: (ctx, { id, ...dto }) => this.deals.update(ctx, id, dto),
            },
            {
                ...base, name: 'crm_deals_change_stage', permission: 'crm.deals.change_stage', sensitive: true,
                description: 'Move a deal to a stage of its pipeline. The lost stage needs lost_reason_id (see crm_settings_list). Won/lost need human confirmation for AI callers.',
                input: ChangeStageSchema,
                handler: (ctx, { id, ...dto }) => this.deals.changeStage(ctx, id, dto),
            },
            {
                ...base, name: 'crm_deals_assign', permission: 'crm.deals.assign',
                description: 'Change the owner of a deal.',
                input: z.object({ id: z.string().uuid(), owner_membership_id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.assign(ctx, args.id, args.owner_membership_id),
            },
            {
                ...base, name: 'crm_deals_won', permission: 'crm.deals.change_stage', sensitive: true,
                description: 'Mark a deal as won: moves it to the won stage of its pipeline, sets the close date (today unless actual_close_date) and turns a prospect company into a customer unless set_customer is false.',
                input: WonDealSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.deals.markWon(ctx, id, dto),
            },
            {
                ...base, name: 'crm_deals_lost', permission: 'crm.deals.change_stage', sensitive: true,
                description: 'Mark a deal as lost with lost_reason_id (loss reasons from crm_settings_list), optional lost_reason text, competitor and actual_close_date.',
                input: LostDealSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.deals.markLost(ctx, id, dto),
            },
            {
                ...base, name: 'crm_deals_reopen', permission: 'crm.deals.update',
                description: 'Reopen a won, lost or abandoned deal: back to stage_id (an open stage of its pipeline) or the last open stage it was in. Clears the close date and loss reason.',
                input: ReopenDealSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.reopen(ctx, args.id, args.stage_id),
            },
            {
                ...base, name: 'crm_deals_set_line_items', permission: 'crm.deals.update',
                description: 'Replace ALL line items of a deal with the given list and recompute its value, recurring/one-time values, discount and tax. It replaces the whole list: to add items, first read the current ones with crm_deals_get and send them together with the new ones; an empty list removes every line. Needs crm.financials.read; an order discount above your discount policy needs crm.deals.approve_discount.',
                input: ReplaceLineItemsSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => {
                    if (!ctx.can('crm.financials.read')) throw new ForbiddenException({ message: 'You need the permission crm.financials.read.', code: 'permission_denied', permission: 'crm.financials.read' });
                    return this.deals.replaceLineItems(ctx, args.id, args.items, args.discount_percent);
                },
            },
            {
                ...base, name: 'crm_deals_contacts_add', permission: 'crm.deals.update',
                description: 'Add a contact to a deal with an optional role, or change the role when the contact is already on it.',
                input: DealContactSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.addContact(ctx, args.id, args.contact_id, args.role),
            },
            {
                ...base, name: 'crm_deals_contacts_remove', permission: 'crm.deals.update',
                description: 'Remove an additional contact from a deal; the contact record itself is kept.',
                input: z.object({ id: z.string().uuid(), contact_id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.removeContact(ctx, args.id, args.contact_id),
            },
            {
                ...base, name: 'crm_deals_archive', permission: 'crm.deals.archive',
                description: 'Archive a deal: it leaves lists, the board and reports but keeps its data. Restore with crm_deals_restore.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.archive(ctx, args.id, true),
            },
            {
                ...base, name: 'crm_deals_restore', permission: 'crm.deals.archive',
                description: 'Restore an archived deal to lists, the board and reports.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.archive(ctx, args.id, false),
            },
            {
                ...base, name: 'crm_deals_delete', permission: 'crm.deals.delete', sensitive: true,
                description: 'Move a deal to the CRM trash; it can be restored from the trash (crm_trash_restore) until purge_at.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.deals.remove(ctx, args.id),
            },
            {
                ...base, name: 'crm_deals_export', permission: 'crm.deals.export', sensitive: true, read_only: true,
                description: 'Export the deals matching the crm_deals_list filters (up to 10,000) as CSV text: returns { filename, content, count }. Value and currency columns only with crm.financials.read.',
                input: DealQuerySchema,
                handler: (ctx, args) => this.deals.export(ctx, args),
            },
        ]);
    }
}
