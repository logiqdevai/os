import { DecimalLike } from '@/shared/utils/money/interfaces/money.interface';
import { ScopedRecord } from '@/shared/authorization/interfaces/authorization.interface';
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

/** What approvers are told about the item waiting for them. */
export interface ApprovalTarget {
    /** Shown in the notification, e.g. "Invoice INV-0012". */
    label: string;
    /** The item's scope: when a step names nobody, only approvers whose scope reaches it are asked. */
    scope?: ScopedRecord;
}
