---
title: Add parties and signatories to a contract
summary: Set who the contract is between and who signs for each party, before you send it for signature.
order: 20
keywords: [signer, signatory, parties, who signs, add signer, counterparty]
permissions: [contracts.contracts.update]
mcp_tools: [contracts_contracts_update, contracts_contracts_get, contracts_parties_set, contracts_references_lookup]
related: [create-a-contract, send-contract-for-signature]
---

Parties are the organizations in the contract. Signatories are the people who receive signing links.

## Before you start
- You need permission to edit contracts.

## Steps
1. Open the contract from [All contracts](/contracts) and go to the **Parties** tab.
2. Click **Edit parties**.
3. For each party, choose the type (Agency (us), Customer, Vendor, Partner, Contractor, Employee or Other) and enter the **Legal name**, **Registration number** and **VAT number**. Click **Add party** for more.
4. Add signatories to each party:
   - **Add a team member**: a member of your team (shown with their photo or initials).
   - **Add contact signatory**: a contact from the CRM.
   - **Other person**: type the name, title and email.
5. Click **Save parties**.

## Good to know
- Left blank, the **Registration number**, **VAT number** and address are filled in when you save: for your own party
  from the organization profile, for other parties from their CRM company (or the company of a contact signatory).
- Parties and signatories cannot change once signing has started.
- Signatories who are not required show as **optional**.
- The **Parties** tab also lists **Linked projects**. See [Create a project from a contract](/guide/contracts/contract-to-project).
