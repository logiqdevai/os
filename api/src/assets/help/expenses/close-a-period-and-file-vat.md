---
title: Close a period and file a VAT return
summary: Close each month once it is reconciled, prepare the VAT return, and mark it filed and paid.
order: 120
keywords: [close month, financial period, lock period, vat return, file vat, month end, tax return]
permissions: [finance.periods.manage, finance.vat.manage, finance.vat.read]
mcp_tools: [finance_periods_manage, finance_vat_read, finance_periods_list, finance_periods_get, finance_periods_create, finance_periods_generate, finance_vat_returns_create, finance_vat_returns_update]
related: [view-profit-and-loss, set-up-tax-rates]
---

## Create and close periods
1. Go to [Periods](/expenses/periods), pick the **Year** and click **Create months for** the year.
2. When a month is reconciled, click the actions button on its row and choose **Close**, then **Close period**. No new
   records can be posted into a closed period.
3. Choose **Reopen** to post into it again, or **Lock permanently** after filing. Locking cannot be undone.

You need permission to manage periods.

## Prepare and file the VAT return
1. On a closed period, click the actions button and choose **Prepare VAT return**.
2. Go to [VAT](/expenses/vat). The return is listed under **VAT returns**.
3. Click **Mark filed**, add the **Reference from the tax authority** and confirm. The totals are frozen once filed.
4. Click **Mark paid** when you have paid the VAT.

You need permission to manage VAT.

## Check VAT before filing
[VAT](/expenses/vat) shows **VAT collected** on income minus **VAT paid** on expenses. Use **Group** to see it
**By VAT rate**, **By category**, **By customer / supplier** or **By month**.
