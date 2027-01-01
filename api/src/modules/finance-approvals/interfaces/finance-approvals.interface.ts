import { DecimalLike } from '@/shared/utils/money/interfaces/money.interface';
import { LedgerRecordType } from 'generated/prisma';

export interface RuleStep {
    step?: number;
    name?: string;
    approver?: { membership_id?: string; role_id?: string; team_id?: string };
}

export interface ApprovalSubject {
    amount: DecimalLike;
    currency: string;
    branch_id?: string | null;
    record_type?: LedgerRecordType | null;
}
