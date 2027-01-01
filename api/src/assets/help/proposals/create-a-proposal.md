---
title: Create a proposal
summary: Start a draft proposal for a CRM company, optionally from a template and linked to a deal, then write its content.
order: 10
keywords: [quote, quotation, estimate, offer, new proposal, pitch, bid, deal line items, copy products from deal, delete proposal, trash, restore proposal]
permissions: [proposals.proposals.create, proposals.proposals.update, crm.deals.read, crm.financials.read, proposals.proposals.delete, proposals.trash.manage]
mcp_tools: [proposals_proposals_create, proposals_proposals_update_content, proposals_ai_generate, proposals_proposals_delete, proposals_trash_list, proposals_trash_restore, proposals_proposals_update, proposals_proposals_duplicate, proposals_proposals_archive, proposals_proposals_unarchive, proposals_form_options_lookup, proposals_proposals_summary, proposals_ai_status]
related: [proposal-pricing-and-payments, proposal-templates, send-a-proposal, lead-to-proposal, restore-from-the-trash]
---

A proposal (or quote) is made for a company in the CRM. It goes through versions: you edit a draft, send it, and every
sent proposal stays bound to the exact version the customer saw.

## Before you start
- You need permission to create proposals.
- The customer must be a company in the CRM. If you only have a lead, [convert it first](/guide/crm/lead-to-proposal).

## Steps
1. Go to [Proposals](/proposals) and click **New proposal**. To quote a deal, open the deal in [Deals](/crm/deals) and click **Create proposal** instead: the deal, customer, primary contact, title and currency are filled in.
2. Enter the **Title**, for example "Website redesign and care plan".
3. Pick the **Customer** (a company) and the **Primary contact** who receives it.
4. Optional: link a **Deal** and a **Linked project**, and choose the **Owner** and **Branch**. With a deal, **Line items from the deal** shows the deal's products. Keep the switch on to copy them into the pricing, or turn it off.
5. Pick a **Template**, or keep **Standard sections**. The template's sections, payment terms and validity are copied.
6. Check **Currency** and **Language**, then click **Create and open editor**.
7. On the **Content** tab, click **Add** to add sections, or edit the ones from the template. Mark a section **Internal** to keep it out of the customer's view.
8. Add prices on the **Pricing** tab. See [Pricing and payment schedule](/guide/proposals/proposal-pricing-and-payments).

Changes save automatically while you type.

## Good to know
- The number is assigned when you create the draft. To change it, open **More** > **Change number**. It works in any status, and the number must be unused: if another proposal (also one in the trash) has it, the window says so. A number in your numbering format (for example PRO-2027-0050) moves the numbering on, so new proposals never get a number that is in use.
- When the customer accepts a proposal linked to a deal, the deal is marked won.
- Copied deal line items keep the product, name, description, quantity, unit price, discount, tax, recurring billing and order. The deal's order discount is added to each line's discount, so the net total matches the deal. They replace the template's default lines.
- Deal line items are copied only if you can see deal amounts (CRM financials permission) and the proposal uses the deal's currency.
- Later edits to the template never change proposals already created from it.
- In a section, click **Insert keyword** to add a value that is filled in when you send, such as **Contact name** or **Proposal number**. Keywords show as highlighted chips. You can also type one, such as `{{contact.name}}`. They are filled in on the customer page, in the PDF and in the client portal.
- **AI draft** writes sections and line items from the linked deal and your notes, using your organization's OpenAI key. Notes and the drafted sections use the same text editor as the proposal. Nothing changes until you click **Apply**.
- **Preview** shows what the customer will see.
- To delete a draft, click **Move to trash** in its row menu on [Proposals](/proposals). Only proposals that were never sent can be deleted; cancel or archive a sent one instead.
- The **More** menu of a proposal holds the less common actions: **Download PDF**, **New customer link**, **Create project** or **Open project**, **Duplicate**, **Edit details**, **Change number**, **Mark lost**, **Cancel proposal** and **Archive**.
- **Archive** (in the row menu or the **More** menu of a proposal) hides it from the list; nothing is deleted. To find archived proposals, switch the list filter from **Active** to **Archived**. An archived proposal shows an **Archived** badge; click **Restore** in its row menu or **More** menu to bring it back.
- A trashed draft stays in the [Proposals trash](/proposals/trash) for the trash period (30 days by default). Anyone who can delete proposals can restore it from there; after the period it is deleted permanently with its versions. Deleting it forever right away or emptying the trash needs permission to manage the Proposals trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
