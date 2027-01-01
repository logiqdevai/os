---
title: Bill a customer every period with a subscription
summary: Create a subscription for a retainer, maintenance plan or hosting so an invoice is created each period.
order: 100
keywords: [recurring invoice, subscription, retainer, monthly invoice, maintenance plan, mrr, repeat billing, trial]
permissions: [finance.subscriptions.manage, finance.subscriptions.read, finance.invoices.create, finance.invoices.send]
mcp_tools: [finance_subscriptions_manage, finance_subscriptions_cancel, finance_subscriptions_read, finance_subscriptions_get, finance_subscriptions_change_plan, finance_subscriptions_pause, finance_subscriptions_resume, finance_subscriptions_reactivate, finance_subscriptions_invoice_now]
related: [manage-products-and-prices, send-an-invoice-and-get-paid, set-up-a-customer-billing-profile]
---

A subscription bills the same amount every period (daily, weekly, monthly, quarterly or yearly). At the start of each
period an invoice is created and finalized automatically.

## Before you start
- You need permission to manage subscriptions.
- The customer needs a billing profile: see [Set up a customer billing profile](/guide/billing/set-up-a-customer-billing-profile).
- To use a plan from the catalog, the product needs a recurring price: see [Manage products and prices](/guide/billing/manage-products-and-prices).

## Steps
1. Go to [Subscriptions](/billing/subscriptions) and click **New subscription**.
2. Pick the **Customer**.
3. In **Plan**, pick a recurring price from the catalog, or keep **Custom amount** and fill in **Description**,
   **Amount per period** and **Billing** (the interval).
4. Set **Quantity**, **Start** and, if you offer one, **Trial days**.
5. Click **Create subscription**. The first invoice is created now, or when the trial ends.

## Send the period's invoices
Generated invoices are finalized (they have a number and are **Open**) but you still send them. Open the invoice from
the subscription's **Invoices** section and click **Send**.

## Manage a subscription
Open it from [Subscriptions](/billing/subscriptions):
- **Invoice this period**: create this period's invoice now (only once per period).
- **Pause** and **Resume**.
- **Cancel**: pick **When** (**At the end of the current period** or **Immediately**) and a reason. A subscription set
  to end shows **Keep subscription** to undo it.

## Good to know
- The list shows **MRR**, **ARR** and **Active subscriptions**.
- The **History** section lists every change to the subscription.
