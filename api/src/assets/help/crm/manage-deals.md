---
title: Create deals and move them through the pipeline
summary: Create a deal, move it between stages on the board, add line items, and mark it won or lost.
order: 40
keywords: [opportunity, sale, pipeline, kanban, board, won, lost, close deal, stage]
permissions: [crm.deals.create, crm.deals.read, crm.deals.update, crm.deals.change_stage, proposals.proposals.create]
mcp_tools: [crm_deals_create, crm_deals_board, crm_deals_change_stage, crm_deals_update, crm_deals_get, crm_deals_won, crm_deals_lost, crm_deals_reopen, crm_deals_set_line_items, finance_catalog_read, finance_tax_rates_read, crm_deals_contacts_add, crm_deals_contacts_remove, crm_deals_archive, crm_deals_restore, crm_deals_delete, crm_deals_export]
related: [convert-a-lead, set-up-pipelines, forecast-and-targets, deal-to-project, lead-to-proposal]
---

A deal is an opportunity you are working to close. Deals live in a pipeline and move from stage to stage until they
are won or lost.

## Before you start
- You need permission to create deals and to change their stage.

## Create a deal
1. Go to [Deals](/crm/deals) and click **New deal** (or **New deal** in the app header).
2. Enter the **Deal name**, pick the **Pipeline** and **Stage**, the **Company** and **Primary contact**.
3. Set the **Value**, **Currency** and **Expected close** date. Optional: **Owner**, **Source**, **Deal type**, **Next step** and **Description**.
   The **Deal type** list comes from [CRM settings](/guide/crm/crm-settings) and starts on the default type. Custom fields are
   under **Custom fields** at the end of the form: click it to show them.
4. Click **Create deal**.

Converting a lead can create the deal for you. See [Convert a lead](/guide/crm/convert-a-lead). You can also start a deal
from a contact: on the **Deals** tab click **Deal**. The company and contact are filled in.

## Move a deal to another stage
- On the board view of [Deals](/crm/deals), drag the card to another stage, or use **Move to** on the card.
- On the deal page, change the stage in the stage picker.
- Deals that sit in a stage too long are marked **Stale**.

## Add line items
1. Open the deal and go to the **Line items** tab.
2. Click **Add line items**, then **Add item** for each product or service. Pick an item from your catalog to fill in
   the name, price and default tax, or keep **Custom line** and type it. Set quantity, unit price and discount, and pick
   the **Tax** from your [tax rates](/billing/tax). Tick **Recurring (monthly)** for repeating fees.
3. Click **Done**. The deal value is now calculated from the items.

## Close the deal
1. Open the deal and click **Won** or **Lost**.
2. For **Won**: set the **Close date** and **Why we won**. Leave **Mark the company as a customer** on to move the company to a customer lifecycle stage. Click **Mark won**.
3. For **Lost**: pick a **Reason**, optionally the **Competitor** and **Details**, then click **Mark lost**.
4. Use **Reopen** if you closed it by mistake.

When the customer accepts a proposal linked to the deal, the deal is marked won for you, unless its pipeline turns this off. See [Set up pipelines](/guide/crm/set-up-pipelines).

## Send a proposal for the deal
1. Open the deal and click **Create proposal**. You need permission to create proposals.
2. The title, customer, primary contact and currency come from the deal, and the deal's line items are copied into the proposal pricing. Pick a **Template** and click **Create and open editor**.
See [From lead to deal to proposal](/guide/crm/lead-to-proposal).

## Good to know
- Deleting a deal or lead moves it to the [CRM trash](/crm/trash); restore it from there until the trash period ends. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Archiving a deal or lead hides it from lists and the board. To bring it back, set the list filter to **Archived**, open it and pick **Restore** in the **More actions** menu (⋯), or select rows and click **Restore**.
- Line items need the CRM financials permission. Without it, amounts are hidden.
- The **History** tab shows every stage change.
- After a win, use **Create project** on the deal page. See [Start a project from a won deal](/guide/crm/deal-to-project).
