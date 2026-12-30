import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { ProposalsService } from './proposals.service';

/** Proposals in the global search (shared/search): title and number (PRO-2026-001), in the caller's proposal scope. */
@Injectable()
export class ProposalsSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly proposals: ProposalsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'proposal', module: ModuleKey.PROPOSALS, label: 'Proposal', plural: 'Proposals', permissions: ['proposals.proposals.read'],
            delegate: (db) => db.proposal,
            where: { deleted_at: null },
            fields: ['title', 'number'],
            is_exact: (r, q) => String(r.number ?? '').toLowerCase() === q.toLowerCase(),
            select: { title: true, number: true, status: true, company: { select: { name: true } } },
            display: (r) => ({ title: r.title, subtitle: [r.number, r.company?.name, r.status ? String(r.status).charAt(0) + String(r.status).slice(1).toLowerCase().replace(/_/g, ' ') : null].filter(Boolean).join(' · ') }),
            scope: (ctx) => this.proposals.scopeWhere(ctx, 'proposals.proposals.read') as Record<string, unknown>,
            route: (r) => `/proposals/${r.id}`,
        });
    }
}
