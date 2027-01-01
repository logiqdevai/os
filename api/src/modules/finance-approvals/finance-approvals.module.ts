import { Module } from '@nestjs/common';
import { NumberingModule } from '@/modules/numbering/numbering.module';
import { FinanceApprovalsService } from './finance-approvals.service';

/** Approval policy and records shared by 08 Billing and 09 Ledger; re-exports numbering, which both need. */
@Module({
    imports: [NumberingModule],
    providers: [FinanceApprovalsService],
    exports: [FinanceApprovalsService, NumberingModule],
})
export class FinanceApprovalsModule { }
