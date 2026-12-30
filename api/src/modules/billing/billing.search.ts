import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { InvoicesService } from './services/invoices.service';

const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });

/** Invoices in the global search (shared/search): number, notes and the customer's name, in the caller's invoice scope. */
@Injectable()
export class BillingSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly invoices: InvoicesService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'invoice', module: ModuleKey.FINANCE, label: 'Invoice', plural: 'Invoices', permissions: ['finance.invoices.read'],
            delegate: (db) => db.invoice,
            where: { deleted_at: null },
            fields: ['number', 'notes'],
            match: (q) => [{ company: { name: contains(q) } }],
            is_exact: (r, q) => String(r.number ?? '').toLowerCase() === q.toLowerCase(),
            select: { number: true, status: true, total: true, currency: true, notes: true, company: { select: { name: true } } },
            display: (r) => ({ title: r.number ? `Invoice ${r.number}` : 'Draft invoice', subtitle: [r.company?.name, r.total != null ? `${r.total} ${r.currency}` : null, r.status ? String(r.status).toLowerCase().replace(/_/g, ' ') : null].filter(Boolean).join(' · ') }),
            snippet_fields: ['notes'],
            scope: (ctx) => this.invoices.scope(ctx, 'finance.invoices.read') as Record<string, unknown>,
            route: (r) => `/billing/invoices/${r.id}`,
        });
    }
}
