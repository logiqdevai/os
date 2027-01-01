---
title: Create a contract
summary: Draft a new contract for a customer from a contract type and template, with term, renewal and value.
order: 10
keywords: [new contract, agreement, msa, sow, nda, retainer, draft contract, delete contract, trash, restore contract]
permissions: [contracts.contracts.create, contracts.contracts.update, contracts.confidential_terms.read, contracts.contracts.delete, contracts.trash.manage]
mcp_tools: [contracts_contracts_create, contracts_contracts_update, contracts_templates_list, contracts_contracts_delete, contracts_trash_list, contracts_trash_restore, contracts_versions_get, contracts_versions_create, contracts_versions_update, contracts_version_sections_set, contracts_versions_compare, contracts_contract_history_get, contracts_references_lookup]
related: [contract-parties-and-signers, review-and-approve-a-contract, contract-templates-and-clauses, proposal-to-contract, restore-from-the-trash]
---

A contract starts as a draft. Its document is generated from a template, then reviewed, approved and signed.

## Before you start
- You need permission to create contracts.
- Value and payment terms are confidential. You need access to confidential terms to set them.
- If the customer accepted a proposal, you can [create the contract from the proposal](/guide/proposals/proposal-to-contract) instead.

## Steps
1. Go to [All contracts](/contracts) and click **New contract**.
2. Enter the **Title**, for example "Master services agreement — Acme".
3. Pick the **Contract type** and the **Template** (or **Standard sections**).
4. Pick the **Customer** company. It is added as the customer party. Choose the **Owner**.
5. Set the **Start date**, **End date**, **Renewal**, **Renewal term (months)** and **Notice period (days)**.
6. Set the **Currency**, **Total value**, **Recurring value**, **Billing frequency** and **Payment terms**.
7. Tick the personal data option if the work involves processing personal data. This adds DPA clauses when the template has them.
8. Click **Create contract**.

## Next steps
1. Check the text on the **Document** tab. Click **Edit document** to change sections in a draft.
2. Add the signatories on the **Parties** tab. See [Parties and signatories](/guide/contracts/contract-parties-and-signers).
3. [Review and approve](/guide/contracts/review-and-approve-a-contract) the version, then [send it for signature](/guide/contracts/send-contract-for-signature).

## Good to know
- The number is assigned when you save.
- Use **Edit details** in the **More actions** menu to change dates, renewal, value or owner later. Details save automatically.
- **Move to trash** (in the **More actions** menu) works for a draft that was never sent for signature. Signed or sent contracts are legal records: archive them instead. If the contract type has a retention period, a terminated, expired or cancelled contract can be deleted once that period has passed since it closed, unless amendments or renewals refer to it.
- **Archive** (in the **More actions** menu) hides a contract from lists; nothing is deleted. To find archived contracts, switch the list filter on [Contracts](/contracts) from **Active** to **Archived**. An archived contract shows an **Archived** badge; click **Restore** in its **More actions** menu to bring it back.
- A trashed draft stays in the [Contracts trash](/contracts/trash) for the trash period (30 days by default). Anyone who can delete contracts can restore it from there; after the period it is deleted permanently. Deleting it forever right away or emptying the trash needs permission to manage the Contracts trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
