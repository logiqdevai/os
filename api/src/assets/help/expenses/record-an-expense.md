---
title: Record an expense
summary: Add a supplier bill or purchase to the ledger with its category, VAT and payment status.
order: 10
keywords: [expense, bill, purchase, cost, supplier invoice, receipt, spend, add expense, vat on expenses, upload receipt, attach invoice, receipt photo]
permissions: [finance.expenses.create, finance.expenses.update, finance.expenses.read, finance.expenses.delete, finance.expenses_trash.manage]
mcp_tools: [finance_records_create, finance_records_update, finance_records_get, finance_categories_read, finance_records_attachments_add, finance_records_attachments_remove, finance_records_attachment_url, expenses_trash_list, expenses_trash_restore, finance_records_post, finance_records_delete, finance_records_export, finance_insights_detect, finance_insights_decide]
related: [read-supplier-invoices-with-ai, record-income, mark-a-record-as-paid, manage-categories-and-payment-methods, set-supplier-defaults, approve-expense-records, restore-from-the-trash]
---

Every expense is a record in the ledger. VAT is calculated from the amount and the rate you pick.

> Have the supplier invoice or receipt as a PDF or photo? Let AI fill in the record for you: see
> [Read supplier invoices and receipts with AI](/guide/expenses/read-supplier-invoices-with-ai).

## Before you start
- You need permission to create expenses.
- Set up your expense categories first: see [Manage categories and payment methods](/guide/expenses/manage-categories-and-payment-methods).

## Steps
1. Go to [Income & expenses](/expenses) and click **Expense** (or click **New record** in [Ledger](/expenses/ledger)).
2. Under **Record**, fill in **Description** (for example "Office rent October") and pick a **Category**.
3. Pick the **Supplier**. Known suppliers fill in their default category and VAT.
4. Fill in **Date**, an optional **Due date**, the supplier's invoice number in **Reference**, and a **Project** if the
   cost belongs to one.
5. Under **Amount & VAT**, enter the **Amount** and choose whether **The amount** is **Amount includes VAT** or
   **Amount excludes VAT**. Pick the **Currency**, a **VAT rate** (or **Custom %** and type the **VAT %**) and the
   **VAT treatment**. The **Net**, **VAT** and **Gross** preview updates as you type.
6. If the document shows a different VAT amount because of rounding, turn on **Override VAT amount** and type it.
7. Under **Payment**, pick **Paid from / into**. If it is already paid, turn on **Already paid** and set **Paid on**.
8. Click **Save and post**, or **Save as draft** to finish it later.

## Attach the receipt or supplier invoice
1. Open the record from [Ledger](/expenses/ledger).
2. Under **Receipts & documents**, pick what the file is (**Receipt**, **Invoice**, **Payment confirmation**,
   **Contract**, **Expense documentation** or **Other**) and click **Upload file**. You can pick several files at once.
3. Click a file name to preview it, or the download icon to save it. The bin icon removes it from the record.

## Good to know
- A draft does not count in reports until you click **Post** on it. Drafts save automatically when you edit them.
- Large amounts may need a second person: the record waits as **Waiting for approval**. See
  [Approve expense records](/guide/expenses/approve-expense-records).
- To change a posted record, click **Edit**, then **Save changes**. Every change to a posted record is kept in its **History**.
- To cancel a posted record, click **Void** and give a reason. It stays in the history but no longer counts in reports.
- Only drafts can be deleted. Open the draft, click **Move to trash** and confirm. It goes to the
  [Income & expenses trash](/expenses/trash) (**Trash** in the sidebar), where it can be restored until the trash period
  ends (30 days by default); then it is deleted permanently. Its history stays in the audit log and its files stay in
  [Files](/files). Only members who can manage the Income & expenses trash can delete records forever or change the
  trash period (**Trash** tab in [Categories & settings](/expenses/categories)). See
  [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- You need permission to edit expenses to upload or remove files. A voided record's files can be viewed but not changed.
- Files are stored in [Files](/files) with the record. Removing one from the record does not delete the file.
