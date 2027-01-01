---
title: Create an invoice
summary: Create a draft invoice for a customer, add line items and taxes, then approve, send and download it as a PDF.
order: 10
keywords: [invoice, bill, new invoice, charge a client, draft invoice, line items, due date, vat, pdf, issue invoice]
permissions: [finance.invoices.create, finance.invoices.update, finance.invoices.approve, finance.invoices.send, finance.catalog.read]
mcp_tools: [finance_invoices_create, finance_invoices_create_from_time, finance_invoices_add_time, finance_invoices_approve, finance_invoices_send, finance_invoices_get, finance_billing_profiles_read, finance_invoice_proposal_sources_read, finance_invoices_update, finance_invoices_duplicate, finance_invoices_delete, finance_project_billing_list, finance_project_billing_set]
related: [set-up-a-customer-billing-profile, send-an-invoice-and-get-paid, record-a-payment, invoice-an-accepted-proposal, bill-tracked-time-to-a-client, manage-products-and-prices, set-up-tax-rates]
---

An invoice starts as a draft. You can change a draft as often as you like. It gets its invoice number only when it is
approved or sent, so deleted drafts never leave gaps in your numbering.

## Who can be the customer
- You always invoice a **billing profile**. A billing profile holds the invoicing details (legal name, billing e-mail,
  VAT number, address, currency and payment terms) of one company in the CRM.
- Every billing profile belongs to a CRM company. You cannot invoice a contact or a lead directly. To bill a person,
  add a company for them in [Companies](/crm/companies) and create its billing profile.
- If the customer has no billing profile yet, create one first: see
  [Set up a customer billing profile](/guide/billing/set-up-a-customer-billing-profile).

## Before you start
- You need permission to create invoices. To pick products from the catalog you also need permission to read the catalog.
- Add your tax rates under [Tax rates](/billing/tax) so you can pick them on each line.

## Steps
1. Go to [Invoices](/billing/invoices) and click **New invoice**. You can also click **New invoice** on a customer page
   in [Customer billing](/billing/customers); the customer is then filled in for you.
2. Under **Customer**, pick the billing profile in **Customer**. The currency comes from the customer.
3. Optional: in **From proposal**, pick one of the customer's proposals to copy its lines. See
   [Invoice an accepted proposal](/guide/billing/invoice-an-accepted-proposal).
4. Optional: pick a **Project** to link the invoice to a project. The list shows the projects of the chosen customer.
   Changing the customer clears the project.
5. Check the **Issue date**. Leave **Due date** empty to use the customer's payment terms (issue date + the terms in
   days, 14 by default), or pick a date.
6. Optional: pick a **Discount** (a coupon from your catalog), or leave **No discount**.
7. Under **Line items**, fill in each line:
   - **Catalog item** (the picker before the description): search your [products and services](/billing/catalog) to
     fill in the description, price and default tax, or keep **Custom line** and type the line yourself.
   - **Description**, **Qty** and **Unit price**.
   - **Discount**: an amount taken off this line.
   - **Tax**: one of your [tax rates](/billing/tax), or **No tax**. Your default tax rate is filled in for new lines.
   Click **Add line** for more lines. The **Subtotal**, **Discount**, **Tax** and **Total** update as you type.
8. Under **Notes**, add **Notes to the customer** and **Payment instructions** (for example your IBAN) if you want them
   on the invoice.
9. Click **Create draft**. The draft opens.

## Approve and send
1. On the draft, check the totals on the **Overview** tab. Click **Edit** to change it; changes save automatically.
2. Click **Approve** to finalize it. The invoice gets its number and its status becomes **Open**, but nothing is sent yet.
3. Click **Send**. In the **Send invoice** dialog, check **To** (the customer's billing e-mail; separate several
   addresses with commas), add an optional **Message** and click **Send**.

You can also click **Send** on a draft directly. Sending finalizes the draft (it gets its number) and sends it in one step.

If your organization has an approval rule for invoices of this amount, the draft shows "Needs approval under …" and
**Send** is hidden until an approver clicks **Approve**. See [Approve invoices and refunds](/guide/billing/approve-invoices-and-refunds).

## Download or print the PDF
Open the invoice, click the **More actions** button (three dots) and choose **Download PDF** or **Print**.

## Good to know
- Only drafts can be edited. To change an issued invoice, issue a credit note or use **Duplicate** in the more actions
  menu to start a new draft from it. See [Issue a credit note](/guide/billing/issue-a-credit-note).
- The customer cannot be changed once the draft exists. Delete the draft (**Move draft to trash** in the more actions
  menu) and start again. A deleted draft stays in the [Billing trash](/billing/trash) for the trash period, so you can
  restore it.
- For customers marked **EU reverse charge** or **Tax exempt** in their billing profile, lines are invoiced without VAT.
- Issued invoices are booked as income in the ledger automatically. The **Ledger record** field on the invoice links to it.
- Totals shown while you type are a preview. The saved invoice is calculated by the server.
- To bill tracked hours, start from [Ready to invoice](/time/unbilled) instead: it builds the lines from approved time.
  On a draft, click **Add time entries** under **Line items** to pick the customer's approved billable time entry by
  entry and add it as lines. See [Bill tracked time to a client](/guide/time/bill-tracked-time-to-a-client).
  Lines that bill time say so under the description. Removing such a line puts its time back in Ready to invoice.
- A line with a write-off or write-up shows it under the description, and it is included in the line's **Net**. Editing
  other fields of the draft keeps it.
