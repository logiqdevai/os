---
title: Bill tracked time to a client
summary: Turn approved billable hours that are not invoiced yet into a draft invoice for the customer in a few clicks.
order: 60
keywords: [invoice time, bill hours, unbilled time, ready to invoice, time and materials, hourly billing, billable hours, create invoice from time]
permissions: [time.entries.read_all, finance.invoices.create, finance.invoices.update]
mcp_tools: [time_unbilled_list, finance_invoices_create_from_time]
related: [approve-timesheets, set-billing-rates, create-an-invoice, void-or-write-off-an-invoice]
---

**Ready to invoice** lists approved billable time that is not on an invoice yet. Pick the projects of a customer and
click **Create invoice**: Billing creates a draft invoice with the hours at your billing rates, and the time is marked
invoiced so it cannot be billed twice.

## Before you start
- You need permission to read all time entries and to create invoices. To add time to a draft that already exists you
  also need permission to edit invoices.
- Time must be billable and approved: see [Approve timesheets](/guide/time/approve-timesheets).
- Set billing rates so the time has a value: see [Set billing and cost rates](/guide/time/set-billing-rates). The rate
  is saved on each entry when it is approved.
- The customer needs a billing profile: see
  [Set up a customer billing profile](/guide/billing/set-up-a-customer-billing-profile).

## Steps
1. Go to [Ready to invoice](/time/unbilled). Optionally set the up-to date.
2. Find the customer. Each project shows its billable hours, number of entries, date range and value.
3. Check **Awaiting approval** (time not approved yet) and **Without a rate** (entries valued at 0) and fix them first
   if needed.
4. Tick the projects you want to bill. All projects of the customer are ticked at first.
5. Click **Create invoice** on the customer.
6. In **Put the time on**, keep **A new draft invoice**, or pick one of the customer's drafts to add the time to it.
7. In **Invoice lines**, choose **One line per project**, **One line per project and activity** or
   **One line per time entry**. Time at different rates always goes on separate lines.
8. Click **Create draft** (or **Add to draft**). The invoice opens.
9. Check the lines, then approve and send the invoice. See [Create an invoice](/guide/billing/create-an-invoice).

## Good to know
- Each line shows the hours as **Qty** (unit h), the billing rate as **Unit price** and the work period. Your default
  tax rate is filled in. You can edit the lines on the draft like any other line.
- The time entries become **Invoiced** and cannot be changed any more. The invoice line says how many time entries it
  bills.
- To take time off the invoice, remove its line from the draft, delete the draft or void the invoice. The entries go back
  to **Approved** and show up in Ready to invoice again. See
  [Void, write off or delete an invoice](/guide/billing/void-or-write-off-an-invoice).
- Time without a customer project cannot be invoiced. Move it to a project of the customer first.
- All time on one invoice must be in the invoice's currency.
- For a detailed list of the hours to attach, use [Reports](/time/reports) grouped **By project** and click
  **Export CSV**.
