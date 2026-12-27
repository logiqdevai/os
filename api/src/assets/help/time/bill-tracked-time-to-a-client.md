---
title: Bill tracked time to a client
summary: Find approved billable hours that are not invoiced yet and put them on an invoice for the customer.
order: 60
keywords: [invoice time, bill hours, unbilled time, ready to invoice, time and materials, hourly billing, billable hours]
permissions: [time.entries.read_all, time.reports.read, finance.invoices.create]
mcp_tools: [time_unbilled_list, time_reports_read, finance_invoices_create]
related: [approve-timesheets, set-billing-rates, create-an-invoice]
---

Time tracking does not create invoices by itself. Use **Ready to invoice** to see what to bill, then create the invoice in
Billing.

## Before you start
- You need permission to read all time entries and time reports, and to create invoices.
- Time must be billable and its timesheet approved: see [Approve timesheets](/guide/time/approve-timesheets).
- Set billing rates so the time has a value: see [Set billing and cost rates](/guide/time/set-billing-rates).

## Steps
1. Go to [Ready to invoice](/time/unbilled). Optionally set the up-to date.
2. Find the customer. Each project shows its billable hours, number of entries, date range and value.
3. Check **Awaiting approval** (time not approved yet) and **Without a rate** (entries valued at 0) and fix them first
   if needed.
4. Go to [Invoices](/billing/invoices) and click **New invoice**.
5. Pick the **Customer** and the **Project**.
6. Add a line per project or activity, for example "Development, March" with the hours as **Qty** and your hourly rate
   as **Unit price**.
7. Click **Create draft**, then approve and send it. See [Create an invoice](/guide/billing/create-an-invoice).

## Good to know
- For a detailed list of the hours to attach, use [Reports](/time/reports) grouped **By project** and click
  **Export CSV**.
