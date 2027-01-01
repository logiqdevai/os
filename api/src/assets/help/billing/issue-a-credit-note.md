---
title: Issue a credit note
summary: Reduce what a customer owes on an issued invoice, for the full amount or part of it.
order: 70
keywords: [credit note, credit memo, correct invoice, reduce invoice, partial credit, cancel invoice amount]
permissions: [finance.credit_notes.manage, finance.invoices.read]
mcp_tools: [finance_credit_notes_manage, finance_credit_notes_list, finance_credit_notes_issue, finance_credit_notes_apply, finance_credit_notes_void]
related: [create-an-invoice, refund-a-payment, void-or-write-off-an-invoice]
---

An issued invoice cannot be edited. When it is wrong or the customer should pay less, issue a credit note. The credit note
reduces the amount due on the invoice and the income in the ledger.

## Before you start
- You need permission to manage credit notes.
- The invoice must be issued (not a draft and not void). A draft can simply be edited.

## Steps
1. Go to [Invoices](/billing/invoices) and open the invoice.
2. Click the **More actions** button (three dots) and choose **Credit note**.
3. Keep **Credit the full invoice** on, or turn it off and enter a **Net amount** and pick the **Tax** rate for a partial credit.
4. Enter a **Reason**.
5. Keep **Issue now (assigns a CN number)** on to issue it right away, or turn it off to save a draft credit note.
6. Click **Create credit note**.
7. Open the invoice's **Credit notes** tab and click **Apply** to take the credit off the invoice. A draft credit note
   shows **Issue** first.

The **Credited** card on the invoice shows the total credited, and **Amount due** goes down.

## Find credit notes
[Credit notes](/billing/credit-notes) lists every credit note with its invoice, customer, reason and status (**Draft**,
**Issued**, **Applied**, **Void**). You can **Issue** or **Apply** them from the list too.

## Good to know
- A credit note does not send money back. If the customer already paid, also [refund the payment](/guide/billing/refund-a-payment).
