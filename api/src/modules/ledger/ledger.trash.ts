import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { LedgerRecordStatus, LedgerRecordType, ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { LedgerRecordsService } from './services/ledger-records.service';

/**
 * Draft income and expense records in the Expenses trash (shared/trash). Only drafts can be deleted; posted records are
 * voided instead. LedgerRecord is not in the automatic trash filter: every ledger read keeps its explicit
 * `deleted_at: null`. The daily clean-up (or "Delete forever") removes the record with its attachments and settlements
 * (FK cascade); the files themselves stay in Files. Deleted budgets go to the same trash (their monthly lines cascade on purge).
 */
@Injectable()
export class LedgerTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly records: LedgerRecordsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'ledger_record', module: ModuleKey.INCOME_EXPENSE, entity_type: RecordEntityType.FINANCIAL_RECORD, event_prefix: 'finance.record', label: 'Record', plural: 'Records',
            permissions: ['finance.expenses.delete', 'finance.income.delete'],
            delegate: (db) => db.ledgerRecord,
            select: { number: true, type: true, status: true, description: true, gross_amount: true, currency: true },
            display: (r) => ({
                title: `${r.number} · ${r.description}`,
                subtitle: [r.type === LedgerRecordType.INCOME ? 'Income' : 'Expense', r.gross_amount != null ? `${r.gross_amount} ${r.currency}` : null].filter(Boolean).join(' · '),
            }),
            search: ['number', 'description', 'reference_number', 'counterparty_name'],
            // finance.income.delete / finance.expenses.delete per record type, each in its own scope.
            scope: (ctx) => {
                const where = this.records.readWhere(ctx, 'delete');
                return where.id === '__none__' ? null : (where as Record<string, unknown>);
            },
            assertTrashable: (_ctx, row) => {
                if (row.status !== LedgerRecordStatus.DRAFT) throw new ConflictException({ message: 'Only draft records can be deleted; void posted records instead', code: 'ledger_record_not_draft' });
            },
            route: (id) => `/expenses/records/${id}`,
            purge: async (_ctx, row, db) => {
                await db.ledgerRecord.delete({ where: { id: row.id } });
            },
        });
        // A trashed budget keeps its name for its year (unique): creating another one with it asks to restore or delete it first.
        this.registry.register({
            type: 'ledger_budget', module: ModuleKey.INCOME_EXPENSE, event_prefix: 'finance.budget', label: 'Budget', plural: 'Budgets',
            permissions: ['finance.budgets.manage'],
            delegate: (db) => db.ledgerBudget,
            select: { name: true, fiscal_year: true, status: true },
            display: (r) => ({ title: r.name, subtitle: [r.fiscal_year, String(r.status).toLowerCase()].join(' · ') }),
            search: ['name', 'notes'],
            route: () => '/expenses/budgets',
            purge: async (_ctx, row, db) => { await db.ledgerBudget.delete({ where: { id: row.id } }); },
        });
    }
}
