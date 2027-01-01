import { FinanceApprovalEntityType, ModuleKey } from 'generated/prisma';

/**
 * Per approval target: the permission that decides it (who is asked when a step names nobody), the module its event
 * belongs to, the entity kind, and the app page where the decision is made.
 */
export const APPROVAL_TARGETS: Record<FinanceApprovalEntityType, { permission: string; module: ModuleKey; kind: string; link: (id: string) => string }> = {
    [FinanceApprovalEntityType.INVOICE]: { permission: 'finance.invoices.approve', module: ModuleKey.FINANCE, kind: 'invoice', link: (id) => `/billing/invoices/${id}` },
    [FinanceApprovalEntityType.REFUND]: { permission: 'finance.refunds.approve', module: ModuleKey.FINANCE, kind: 'refund', link: () => '/billing/approvals' },
    [FinanceApprovalEntityType.CREDIT_NOTE]: { permission: 'finance.adjustments.approve', module: ModuleKey.FINANCE, kind: 'credit_note', link: () => '/billing/approvals' },
    [FinanceApprovalEntityType.WRITE_OFF]: { permission: 'finance.adjustments.approve', module: ModuleKey.FINANCE, kind: 'write_off', link: () => '/billing/approvals' },
    [FinanceApprovalEntityType.LEDGER_RECORD]: { permission: 'finance.expenses.approve', module: ModuleKey.INCOME_EXPENSE, kind: 'ledger_record', link: (id) => `/expenses/records/${id}` },
    [FinanceApprovalEntityType.EXPENSE_CLAIM]: { permission: 'finance.expense_claims.approve', module: ModuleKey.INCOME_EXPENSE, kind: 'expense_claim', link: (id) => `/expenses/claims/${id}` },
};

/** Published when a finance approval step opens (first step on request, next step after an approval). */
export const APPROVAL_REQUESTED_EVENT = 'finance.approval.requested';
