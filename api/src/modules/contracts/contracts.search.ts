import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { CONTRACT_READ, contractScopeWhere } from './shared/contracts.utils';

/** Contracts in the global search (shared/search): title and number, in the caller's contract scope. */
@Injectable()
export class ContractsSearch implements OnModuleInit {
    constructor(private readonly registry: SearchRegistry) { }

    onModuleInit() {
        this.registry.register({
            type: 'contract', module: ModuleKey.CONTRACTS, label: 'Contract', plural: 'Contracts', permissions: [CONTRACT_READ],
            delegate: (db) => db.contract,
            where: { deleted_at: null },
            fields: ['title', 'number'],
            is_exact: (r, q) => String(r.number ?? '').toLowerCase() === q.toLowerCase(),
            select: { title: true, number: true, status: true, primary_company: { select: { name: true } } },
            display: (r) => ({ title: r.title, subtitle: [r.number, r.primary_company?.name, r.status ? String(r.status).charAt(0) + String(r.status).slice(1).toLowerCase().replace(/_/g, ' ') : null].filter(Boolean).join(' · ') }),
            scope: (ctx) => contractScopeWhere(ctx, CONTRACT_READ) as Record<string, unknown>,
            route: (r) => `/contracts/${r.id}`,
        });
    }
}
