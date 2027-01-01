/**
 * Items waiting for the signed-in customer, per portal section (07 §3): the navigation shows them as badges.
 * A count is `null` when the section is off for the company or the person's portal role cannot act on it.
 */
export interface PortalAttentionCounts {
    /** Deliverables waiting for your review that you may decide on. */
    approvals: number | null;
    /** Your company's requests waiting for your reply (status category `PENDING_CUSTOMER`). */
    requests: number | null;
    /** Conversations with a team reply you have not read yet. */
    messages: number | null;
    /** Proposals waiting for your answer plus contracts waiting for your signature. */
    agreements: number | null;
    /** Invoices with an amount due (open, pending, partially paid or overdue). */
    billing: number | null;
}
