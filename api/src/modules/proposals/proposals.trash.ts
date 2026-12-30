import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { ProposalsService } from './proposals.service';

/**
 * Proposals and proposal templates in the Proposals trash (shared/trash). Only proposals that never reached a customer
 * can go to the trash; the daily clean-up (or "Delete forever") removes them with their versions, sections and line
 * items (FK cascade), tags, custom field values and links.
 */
@Injectable()
export class ProposalsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly proposals: ProposalsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.PROPOSALS;
        this.registry.registerMany([
            {
                type: 'proposal', module: M, entity_type: RecordEntityType.PROPOSAL, event_prefix: 'proposals.proposal', label: 'Proposal', plural: 'Proposals',
                permissions: ['proposals.proposals.delete'],
                delegate: (db) => db.proposal,
                select: { number: true, title: true, status: true, sent_version_id: true, contract_id: true },
                display: (r) => ({ title: r.title, subtitle: [r.number, r.status ? String(r.status).toLowerCase() : null].filter(Boolean).join(' · ') || null }),
                search: ['title', 'number'],
                scope: (ctx) => this.proposals.scopeWhere(ctx, 'proposals.proposals.delete') as Record<string, unknown>,
                route: (id) => `/proposals/${id}`,
                assertTrashable: (_ctx, row) => {
                    if (row.sent_version_id || row.contract_id) throw new ConflictException({ message: 'A proposal that was sent cannot be deleted. Cancel or archive it instead.', code: 'proposal_was_sent' });
                },
                purge: async (_ctx, row, db) => { await db.proposal.delete({ where: { id: row.id } }); },
            },
            {
                type: 'proposal_template', module: M, event_prefix: 'proposals.template', label: 'Proposal template', plural: 'Proposal templates',
                permissions: ['proposals.templates.manage'],
                delegate: (db) => db.proposalTemplate,
                select: { name: true, work_type: true, language: true },
                display: (r) => ({ title: r.name, subtitle: [r.work_type, r.language ? String(r.language).toUpperCase() : null].filter(Boolean).join(' · ') || null }),
                search: ['name', 'description'],
                // A trashed template is no longer offered as the default for new proposals; restoring does not make it the default again.
                trash_data: { is_default: false },
                route: () => '/proposals/templates',
                // Proposals made from it keep their content (template_id is set to null by the FK); its version snapshots cascade.
                purge: async (_ctx, row, db) => { await db.proposalTemplate.delete({ where: { id: row.id } }); },
            },
        ]);
    }
}
