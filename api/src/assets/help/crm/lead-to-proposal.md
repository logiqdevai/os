---
title: From lead to deal to proposal
summary: Recipe - qualify a lead, convert it into a deal, then send the customer a proposal linked to that deal.
order: 25
keywords: [quote a lead, send quote, proposal for lead, quotation, sales process, lead to proposal]
permissions: [crm.leads.convert, crm.deals.create, crm.financials.read, proposals.proposals.create, proposals.proposals.send]
mcp_tools: [crm_leads_convert, proposals_proposals_create, proposals_proposals_send]
related: [convert-a-lead, create-a-proposal, send-a-proposal, proposal-to-contract]
---

A proposal is always made for a CRM company. A lead is not enough: convert it first, then create the proposal for the
company and link it to the deal.

## Before you start
- You need permission to convert leads and create deals.
- You need permission to create and send proposals.

## Steps
1. Go to [Leads](/crm/leads), open the lead and click **Convert**.
2. Create or link the **Company** and **Contact**, keep **Deal** on and click **Convert lead**. The new deal opens.
3. On the deal page, click **Create proposal**. The new proposal form opens with the **Deal**, **Title**, **Customer**, **Primary contact** and **Currency** filled in from the deal.
4. Check the **Primary contact** who receives it. You can also start from [Proposals](/proposals) with **New proposal** and pick the **Deal** yourself.
   The deal's line items are listed under **Line items from the deal** and are copied into the proposal pricing. Turn the switch off to start from the template's pricing instead.
5. Choose a **Template** and click **Create and open editor**.
6. Write the content and pricing. See [Create a proposal](/guide/proposals/create-a-proposal).
7. Click **Send**. See [Send a proposal](/guide/proposals/send-a-proposal).

## Good to know
- With the deal linked, **AI draft** in the proposal editor can draft sections and line items from the deal, its notes and activities.
- When the customer accepts the proposal, the linked deal moves to the won stage by itself, with the proposal number in **Why we won**. A deal that is already won or lost is left as it is.
- Next: [turn the accepted proposal into a contract](/guide/proposals/proposal-to-contract).
