---
title: Set up tax rates (VAT)
summary: Add the VAT rates you charge, choose the default, and set up reverse charge for EU business customers.
order: 120
keywords: [vat, tax, sales tax, tax rate, reverse charge, inclusive tax, exclusive tax, default vat]
permissions: [finance.catalog.manage, finance.catalog.read]
mcp_tools: [finance_tax_rates_read, finance_catalog_manage, finance_tax_rates_create, finance_tax_rates_update]
related: [create-an-invoice, set-up-a-customer-billing-profile, manage-products-and-prices]
---

Tax rates are used on the line items of invoices, credit notes, deals and proposals, on products and on income and
expense records. People who price deals or edit proposals can pick them too.

## Before you start
- You need permission to manage the catalog.

## Add a tax rate
1. Go to [Tax rates](/billing/tax) and click **New tax rate**.
2. Fill in **Name** (for example "VAT 24%") and **Percentage**.
3. Optional: pick a **Country**, or keep **Any country**.
4. In **Pricing**, choose **Added on top (exclusive)** or **Included in price (inclusive)**.
5. Optional: add a **Note printed on invoices**.
6. Turn on **Default** to pre-fill this rate on new invoice lines.
7. Turn on **Reverse charge** for a reverse-charge rate. Reverse-charge rates are always 0%.
8. Click **Create rate**.

## Change a rate
Click the actions button on the rate's row and choose **Edit**, or **Deactivate** to hide it. A rate already used on
invoices cannot change its percentage: add a new rate instead. The **Used on lines** column shows how often a rate is used.

## Good to know
- Customers marked **EU reverse charge** or **Tax exempt** in their billing profile are invoiced without VAT.
- VAT collected and paid is reported under [VAT](/expenses/vat) in Income & expenses.
