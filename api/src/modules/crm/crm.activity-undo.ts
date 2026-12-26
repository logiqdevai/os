import { Injectable, OnModuleInit } from '@nestjs/common';
import { CrmDealStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ActivityUndoRegistry, archiveUndoHandler } from '@/shared/activity-undo/activity-undo.registry';
import { CrmCompaniesService } from './companies/companies.service';
import { CrmContactsService } from './contacts/contacts.service';
import { CrmDealsService } from './deals/deals.service';

/** `crm.deal.stage_changed` payload fields the undo needs. */
const stageMove = (data: unknown) => {
    const d = (data ?? {}) as { stage_id?: unknown; from_stage_id?: unknown };
    return typeof d.stage_id === 'string' && typeof d.from_stage_id === 'string' ? { stage_id: d.stage_id, from_stage_id: d.from_stage_id } : null;
};

/**
 * CRM undoable activity (14 §7): archived company / contact → restore; deal moved between open stages → back to the
 * previous stage. Moves into or out of Won / Lost are not undoable (marking the customer, lost reasons, close dates).
 */
@Injectable()
export class CrmActivityUndo implements OnModuleInit {
    constructor(
        private readonly registry: ActivityUndoRegistry,
        private readonly prisma: PrismaService,
        private readonly companies: CrmCompaniesService,
        private readonly contacts: CrmContactsService,
        private readonly deals: CrmDealsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            archiveUndoHandler({
                event_key: 'crm.company.archived',
                restored_key: 'crm.company.restored',
                permission: 'crm.companies.archive',
                archivedIds: async (ctx, ids) =>
                    (await this.prisma.crmCompany.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, archived_at: { not: null } }, select: { id: true } })).map((r) => r.id),
                restore: (ctx, id) => this.companies.restore(ctx, id),
            }),
            archiveUndoHandler({
                event_key: 'crm.contact.archived',
                restored_key: 'crm.contact.restored',
                permission: 'crm.contacts.archive',
                archivedIds: async (ctx, ids) =>
                    (await this.prisma.crmContact.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, archived_at: { not: null } }, select: { id: true } })).map((r) => r.id),
                restore: (ctx, id) => this.contacts.archive(ctx, id, false),
            }),
            {
                event_key: 'crm.deal.stage_changed',
                label: 'Move back',
                permission: 'crm.deals.change_stage',
                superseded_by: ['crm.deal.stage_changed', 'crm.deal.won', 'crm.deal.lost', 'crm.deal.reopened'],
                applicable: async (ctx, events) => {
                    const moves = events.map((e) => ({ e, m: stageMove(e.data) })).filter((x) => x.m && x.e.entity_id);
                    if (!moves.length) return new Set();
                    const [deals, stages] = await Promise.all([
                        this.prisma.crmDeal.findMany({ where: { id: { in: moves.map((x) => x.e.entity_id as string) }, organization_id: ctx.organization_id }, select: { id: true, stage_id: true, status: true } }),
                        this.prisma.crmPipelineStage.findMany({ where: { id: { in: moves.map((x) => x.m!.from_stage_id) }, pipeline: { organization_id: ctx.organization_id } }, select: { id: true, is_won: true, is_lost: true } }),
                    ]);
                    const deal = new Map(deals.map((d) => [d.id, d]));
                    const openStage = new Set(stages.filter((s) => !s.is_won && !s.is_lost).map((s) => s.id));
                    return new Set(moves.filter(({ e, m }) => {
                        const d = deal.get(e.entity_id as string);
                        return !!d && d.status === CrmDealStatus.OPEN && d.stage_id === m!.stage_id && openStage.has(m!.from_stage_id);
                    }).map(({ e }) => e.id));
                },
                undo: (ctx, event) => this.deals.changeStage(ctx, event.entity_id as string, { stage_id: stageMove(event.data)!.from_stage_id }),
            },
        ]);
    }
}
