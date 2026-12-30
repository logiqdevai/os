import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { InvoiceStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { TimeEntriesService } from '@/modules/time/entries/time-entries.service';
import { InvoicesService } from './services/invoices.service';

/**
 * Draft invoices in the Billing trash (shared/trash). Only drafts can be deleted: an issued invoice is a financial
 * record and is voided instead, never deleted. The daily clean-up (or "Delete forever") removes the draft with its
 * lines and releases the time entries it billed back to "ready to invoice".
 */
@Injectable()
export class BillingTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly invoices: InvoicesService,
        private readonly time: TimeEntriesService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'invoice', module: ModuleKey.FINANCE, entity_type: RecordEntityType.INVOICE, event_prefix: 'finance.invoice', label: 'Invoice', plural: 'Invoices',
            permissions: ['finance.invoices.delete'],
            delegate: (db) => db.invoice,
            select: { number: true, status: true, total: true, currency: true, company: { select: { name: true } } },
            display: (r) => ({ title: r.number, subtitle: [r.company?.name, r.total != null ? `${r.total} ${r.currency}` : null].filter(Boolean).join(' · ') || null }),
            search: ['number'],
            scope: (ctx) => this.invoices.scope(ctx, 'finance.invoices.delete'),
            assertTrashable: (_ctx, row) => {
                if (row.status !== InvoiceStatus.DRAFT) throw new ConflictException({ message: 'Only drafts can be deleted; void a finalized invoice instead', code: 'invoice_not_draft' });
            },
            route: (id) => `/billing/invoices/${id}`,
            purge: async (ctx, row, db) => {
                await this.time.releaseFromInvoice(ctx, db, row.id);
                await db.invoice.delete({ where: { id: row.id } });
            },
        });
    }
}
