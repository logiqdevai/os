import { Injectable, OnModuleInit } from '@nestjs/common';
import { LedgerRecordType, ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { LedgerRecordsService } from './services/ledger-records.service';

/** Income and expense records in the global search (shared/search): number, description, reference and counterparty, per record type in its own scope. */
@Injectable()
export class LedgerSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly records: LedgerRecordsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'ledger_record', module: ModuleKey.INCOME_EXPENSE, label: 'Record', plural: 'Records', permissions: ['finance.expenses.read', 'finance.income.read'],
            delegate: (db) => db.ledgerRecord,
            where: { deleted_at: null },
            fields: ['number', 'description', 'reference_number', 'counterparty_name'],
            is_exact: (r, q) => String(r.number ?? '').toLowerCase() === q.toLowerCase(),
            select: { number: true, type: true, description: true, gross_amount: true, currency: true, counterparty_name: true },
            display: (r) => ({
                title: r.description || r.number,
                subtitle: [r.number, r.type === LedgerRecordType.INCOME ? 'Income' : 'Expense', r.counterparty_name, r.gross_amount != null ? `${r.gross_amount} ${r.currency}` : null].filter(Boolean).join(' · '),
            }),
            scope: (ctx) => {
                const where = this.records.readWhere(ctx);
                return where.id === '__none__' ? null : (where as Record<string, unknown>);
            },
            route: (r) => `/expenses/records/${r.id}`,
        });
    }
}
