---
title: Approve and reimburse an expense claim
summary: Review a team member's expense claim, approve or reject it, and mark it reimbursed when paid.
order: 50
keywords: [approve claim, reimburse, expense approval, pay employee expenses, reject claim]
permissions: [finance.expense_claims.approve, finance.expense_claims.read]
mcp_tools: [finance_expense_claims_approve, finance_expense_claims_read, finance_expense_claims_get, finance_expense_claims_receipt_url, finance_expense_claims_reject, finance_expense_claims_pay, finance_ledger_approvals_list]
related: [submit-an-expense-claim, approve-expense-records]
---

## Before you start
- You need permission to approve expense claims. You never approve your own.

## Approve or reject
When a claim is submitted, its approvers get a notification that opens the claim.

1. Go to [Approvals](/expenses/approvals). Submitted claims are listed under **Expense claims**. You can click
   **Approve** there, or open the claim.
2. On the claim, check the **Receipts** table and the totals. Click a receipt's file name to preview it, or the
   download icon to save it. Lines without a file show **No receipt**.
3. Click **Approve**, or click **Reject**, enter a **Reason** and confirm. The employee can fix a rejected claim and
   resubmit it.

## Mark it reimbursed
1. Once you have paid the employee, open the approved claim and click **Mark reimbursed**.
2. Pick **Paid from** (the bank account or cash box) and click **Mark reimbursed**.

This posts an expense for the claim total as paid. The claim's **Expense record** field links to it, and the claim
status becomes **Paid**. The claim's receipts are attached to that expense record under **Receipts & documents**.

## Good to know
- [Expense claims](/expenses/claims) lists everyone's claims if you can read all claims. Use the **Whose claims** and
  **Status** filters.
