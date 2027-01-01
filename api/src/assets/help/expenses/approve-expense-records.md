---
title: Approve expense records
summary: Set an approval threshold so large income and expense records need a second member before they count.
order: 60
keywords: [approval threshold, approve expense, four eyes, pending review, waiting for approval]
permissions: [finance.expenses.approve, finance.ledger_settings.manage]
mcp_tools: [finance_records_approve, finance_records_reject, finance_records_post, finance_ledger_approvals_list]
related: [record-an-expense, approve-and-reimburse-an-expense-claim]
---

## Set the threshold
1. Go to [Categories & settings](/expenses/categories) and open the **Settings** tab.
2. Set **Approval threshold**. Records above this amount wait for a second member. Leave it empty for no approval.
3. Turn on **Require approval for imported invoices** to make every expense created from an [imported supplier invoice or receipt](/guide/expenses/read-supplier-invoices-with-ai) wait for approval, whatever the amount. It is on by default.

You need permission to manage ledger settings.

## Approve records
1. Go to [Approvals](/expenses/approvals). Records waiting are listed under **Records**.
2. Click **Approve**, or open the record and click **Approve** or **Reject** (with a reason).

Approvers get a notification that opens the record as soon as it waits for them (and again for each further approval
step). A record waiting shows "Waiting for approval by a second member before it counts in reports." Your own records show
**Yours** in the queue; another member has to approve them. A rejected record goes back to draft for its creator to fix.
