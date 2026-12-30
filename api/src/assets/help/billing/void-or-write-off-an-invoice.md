---
title: Void, write off or delete an invoice
summary: Cancel an issued invoice, mark an unpaid invoice as uncollectible, or move a draft to the trash.
order: 90
keywords: [void invoice, cancel invoice, delete invoice, write off, bad debt, uncollectible, duplicate invoice, trash, restore draft, deleted invoice]
permissions: [finance.invoices.void, finance.invoices.delete, finance.adjustments.manage, finance.invoices.create, finance.billing_trash.manage]
mcp_tools: [finance_invoices_void, billing_trash_list, billing_trash_restore]
related: [issue-a-credit-note, create-an-invoice, restore-from-the-trash]
---

All three actions are in the **More actions** menu (three dots) on the invoice. Which one you see depends on the invoice's
status and your permissions.

## Delete a draft
Choose **Move draft to trash** and confirm with **Move to trash**. Drafts have no number yet, so nothing is lost from
your numbering. You need permission to delete invoices. Only drafts can be deleted: an issued invoice is a financial
record, so you void it instead (see below).

The draft goes to the [Billing trash](/billing/trash) (**Trash** in the sidebar). From there you can restore it until
the trash period ends (30 days by default); then it is deleted permanently. Time entries billed on the draft stay on it
while it is in the trash and go back to [Ready to invoice](/time/unbilled) when it is deleted permanently. To bill
them sooner, remove their lines from the draft before you delete it, or delete the draft forever from the trash. Only
members who can manage the Billing trash can delete items forever, empty the trash or change the trash period. See
[Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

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
