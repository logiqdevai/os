import { Module } from '@nestjs/common';
import { FinanceApprovalsModule } from '@/modules/finance-approvals/finance-approvals.module';
import { FilesModule } from '@/modules/files/files.module';
import { LedgerReportsController } from './controllers/ledger-reports.controller';
import { LedgerImportsController } from './controllers/ledger-imports.controller';
import { LedgerImportsService } from './services/ledger-imports.service';
import { LedgerConfigService } from './services/ledger-config.service';
import { LedgerRecordsService } from './services/ledger-records.service';
import { LedgerSyncService } from './services/ledger-sync.service';
import { LedgerSuppliersService } from './services/ledger-suppliers.service';
import { RecurringExpensesService } from './services/recurring-expenses.service';
import { ExpenseClaimsService } from './services/expense-claims.service';
import { LedgerReportsService } from './services/ledger-reports.service';
import { LedgerPlanningService } from './services/ledger-planning.service';
import { LedgerAutomationService } from './services/ledger-automation.service';
import { LedgerMcp } from './ledger.mcp';
import { LedgerStarterData } from './ledger.starter-data';
import { LedgerTrash } from './ledger.trash';
import { LedgerSearch } from './ledger.search';
import { LedgerRecordsController } from './controllers/ledger-records.controller';
import { LedgerSetupController } from './controllers/ledger-setup.controller';
import { LedgerRecurringController } from './controllers/ledger-recurring.controller';

/**
 * 09 Income & Expense Management (docs/features/09-income-expense-management.md). Owns the ledger; 08 Billing calls
 * LedgerSyncService so every invoice and payment has exactly one income record here.
 */
@Module({
    imports: [FinanceApprovalsModule, FilesModule],
    controllers: [LedgerRecordsController, LedgerSetupController, LedgerRecurringController, LedgerReportsController, LedgerImportsController],
    providers: [LedgerConfigService, LedgerRecordsService, LedgerSyncService, LedgerSuppliersService, RecurringExpensesService, ExpenseClaimsService, LedgerReportsService, LedgerPlanningService, LedgerAutomationService, LedgerImportsService, LedgerMcp, LedgerStarterData, LedgerTrash, LedgerSearch],
    exports: [LedgerConfigService, LedgerRecordsService, LedgerSyncService, LedgerReportsService],
})
export class LedgerModule { }
