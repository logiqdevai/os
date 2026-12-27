---
title: Void, write off or delete an invoice
summary: Cancel an issued invoice, mark an unpaid invoice as uncollectible, or delete a draft.
order: 90
keywords: [void invoice, cancel invoice, delete invoice, write off, bad debt, uncollectible, duplicate invoice]
permissions: [finance.invoices.void, finance.invoices.delete, finance.adjustments.manage, finance.invoices.create]
mcp_tools: [finance_invoices_void]
related: [issue-a-credit-note, create-an-invoice]
---

All three actions are in the **More actions** menu (three dots) on the invoice. Which one you see depends on the invoice's
status and your permissions.

## Delete a draft
Choose **Delete draft** and confirm. Drafts have no number yet, so nothing is lost from your numbering. You need
permission to delete invoices. Time entries billed on the draft go back to
[Ready to invoice](/time/unbilled) so you can bill them again.

## Void an issued invoice
Use this when an invoice was issued by mistake and nothing was paid on it.
1. Choose **Void**.
2. Enter a **Reason** and click **Void invoice**.

The invoice stays in the list for the audit trail but is no longer owed, and its income record is voided. Time entries
billed on it go back to [Ready to invoice](/time/unbilled). You need
permission to void invoices. An invoice with payments cannot be voided: refund the payments or issue a credit note first.

## Mark an invoice uncollectible
Use this when a customer will not pay.
1. Choose **Mark uncollectible**.
2. Enter a **Reason** and click **Write off**.

The unpaid amount is written off. The invoice keeps the **Overdue** status for reporting and shows when and why it was
written off. You need permission to manage adjustments.

## Start over from an existing invoice
Choose **Duplicate** to copy any invoice into a new draft, then edit the draft.
