---
title: Read supplier invoices and receipts with AI
summary: Upload a supplier invoice or receipt, let your AI connection read it, check the values and create the expense record with the file attached.
order: 15
keywords: [invoice import, upload invoice, scan receipt, ocr, ai invoice, read receipt, extract invoice, supplier bill, automatic expense, receipt photo, duplicate invoice]
permissions: [finance.invoice_imports.review, finance.expenses.create, finance.income.create]
mcp_tools: [finance_invoice_imports_read, finance_invoice_imports_get, finance_invoice_imports_upload, finance_invoice_imports_update, finance_invoice_imports_approve, finance_invoice_imports_reject, finance_invoice_imports_retry, finance_invoice_imports_file_url, finance_invoice_imports_mark_duplicate, finance_invoice_imports_delete]
related: [record-an-expense, set-supplier-defaults, approve-expense-records, manage-categories-and-payment-methods]
---

Upload a PDF or photo of a supplier invoice, bill or receipt. Your organization's own AI connection (OpenAI or
Anthropic) reads the supplier, invoice number, dates, currency, totals, VAT, payment details and line items. You check
the values, and only then is the expense record created, with the original file attached.

## Before you start
- You need permission to review invoice imports. To create the record you also need permission to create expenses
  (or income, for income documents).
- An admin connects an OpenAI or Anthropic key in [Integrations](/admin/integrations). Without one, files are still
  stored and you type the values in yourself.
- **AI features** must be on in [Categories & settings](/expenses/categories).

## Steps
1. Go to [Invoice imports](/expenses/imports). You can also click **Read invoice with AI** in [Ledger](/expenses/ledger).
2. Drop one or more files on the page, or click **Upload invoice or receipt**. AI reads PDF, PNG, JPEG, GIF and WebP
   files (images up to 5 MB).
3. The import shows **Reading** for 10 to 60 seconds. When you upload a single file, its review screen opens; otherwise
   click a row in the **To review** tab.
4. On the review screen, the original document is on the left and the values the AI read are on the right. Each value
   shows how sure the AI is. Values under 80% are highlighted: check them against the document.
5. Fix anything that is wrong. Pick the **Supplier (CRM)** if it was not matched, and check **Net**, **VAT amount** and
   **Gross**. Edit, add or remove **Line items** as needed.
6. Under **Create the record**, pick the **Category**, an optional **Project** and **Paid with**. Turn on
   **Already paid** if it is paid, and keep **Remember this supplier** on to reuse the category next time.
7. Click **Approve and create record**. The new record opens, with the file attached as the original under
   **Receipts & documents**.

## If something goes wrong
- **Needs manual entry**: the file could not be read (no AI connection, AI features off, an unsupported file type, a
  very large or blurry scan, or a provider error). The reason is shown at the top. Type the values in and approve, or
  click **Read again** after fixing the cause.
- Click **Save** to keep your edits without creating the record yet.
- Click **Reject** with a reason when the document should not be booked (for example a personal purchase).
- In the list, use the menu on a row to **Read again with AI** or **Discard** an import. Discarding keeps the file in
  [Files](/files).

## Duplicates
- Uploading the same file again marks the import **Duplicate** without reading it.
- When an invoice with the same supplier, invoice number and amount is already booked, the review screen warns you.
  Click **Mark duplicate**, or **Approve and create record** and confirm **Create anyway** if it really is a different
  invoice.

## Good to know
- The AI call runs on your organization's own key. It counts towards the usage and monthly spend limit of that
  connection in [Integrations](/admin/integrations); when the limit is reached, files wait for manual entry.
- Net + VAT must equal the gross, and line items must add up to the net amount, before you can approve.
- The new record follows your approval rules: above the approval threshold it waits for a second person, and with
  **Require approval for imported invoices** on (the default) it always waits. See
  [Approve expense records](/guide/expenses/approve-expense-records).
- **Remember this supplier** saves the name and VAT number as aliases and the category as the supplier's default, so
  the next invoice from them is matched and categorized automatically. See
  [Set supplier defaults](/guide/expenses/set-supplier-defaults).
