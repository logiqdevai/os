---
title: Add pricing and a payment schedule to a proposal
summary: Add line items with quantities, discounts, taxes, optional and recurring items, then split the payment into deposits and milestones.
order: 20
keywords: [line items, price, pricing table, discount, tax, deposit, milestone payment, payment terms, recurring fee, optional item]
permissions: [proposals.proposals.update]
mcp_tools: [proposals_proposals_update_content, proposals_proposals_get, finance_catalog_read, finance_tax_rates_read]
related: [create-a-proposal, send-a-proposal, invoice-from-proposal]
---

Pricing and the payment schedule belong to the proposal's draft version. Totals are calculated for you.

## Before you start
- You need permission to edit proposals. Only a draft version can be edited.

## Add line items
1. Open the proposal from [Proposals](/proposals) and go to the **Pricing** tab.
2. Click **Add line** for each item. Pick a product or service from your catalog in the picker next to the name to fill
   in the name, unit, price and default tax, or keep **Custom line** and type the item yourself. Add an optional group.
3. Set **Qty**, **Unit**, **Unit price** and **Disc. %**, and pick the **Tax** from your [tax rates](/billing/tax) (or
   **No tax**). New lines start with the tax of the line above, or your default tax rate.
4. Tick **Optional** for items the customer can choose to add, or **Recurring** for repeating fees and pick the billing frequency.

Every line needs a name, quantity and price to be saved. Changes save automatically.

A proposal created from a CRM deal already has the deal's line items here. Edit or remove them like any other line.

## Add a payment schedule
1. Go to the **Payments** tab.
2. Add payments such as a deposit or a milestone payment. For each, set the name, when it is due and its share.
3. Enter the **Payment terms** and **Valid for (days)**.

The schedule must add up to 100% before you can send. The valid-until date is set when you send.

## Good to know
- With no schedule, the customer pays according to the payment terms.
- The customer sees optional items and can select them when accepting.
- After acceptance, an invoice can copy these lines. See [Invoice from a proposal](/guide/proposals/invoice-from-proposal).
