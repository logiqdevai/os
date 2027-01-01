---
title: Add companies and contacts
summary: Keep the organizations you work with and the people at them, and see their deals, tasks, projects, proposals, contracts, invoices and tickets in one place.
order: 30
keywords: [account, customer, client, organization, person, people, contact person, company record, customer 360, customer view]
permissions: [crm.companies.create, crm.companies.read, crm.contacts.create, crm.contacts.read, tasks.tasks.read, projects.projects.read, proposals.proposals.read, contracts.contracts.read, finance.invoices.read, support.tickets.read, support.tickets.create, crm.deals.create, documents.vault.read, documents.vault.manage, portal.users.manage]
mcp_tools: [crm_companies_create, crm_companies_list, crm_companies_restore, crm_contacts_create, crm_contacts_list, tasks_tasks_list, tasks_tasks_create, crm_trash_list, crm_trash_restore, crm_companies_lookup, crm_companies_duplicates_search, crm_companies_export, crm_companies_delete, crm_contacts_lookup, crm_contacts_duplicates_search, crm_contacts_export, crm_contacts_assign, crm_contacts_archive, crm_contacts_restore, crm_contacts_delete, crm_notes_update, crm_notes_delete, support_tickets_create, documents_vault_list, documents_vault_create, portal_invitations_manage, platform_taggings_set, platform_saved_views_list, platform_saved_views_create, platform_saved_views_update, platform_saved_views_delete]
related: [convert-a-lead, manage-deals, crm-custom-fields, merge-crm-duplicates, restore-from-the-trash, invite-a-client-to-the-portal]
---

Companies are the organizations you deal with: prospects, customers, partners and vendors share one company record.
Contacts are the people. A contact usually belongs to a company.

## Before you start
- You need permission to create companies or contacts.

## Add a company
1. Go to [Companies](/crm/companies) and click **New company**.
2. Enter the **Name**. Pick a **Type** and a **Lifecycle stage**.
3. Add what you know: **Website**, **Email**, **Phone**, **Industry**, **Company size**, **Country**, **VAT number**, **Source**, **Owner** and **Description**.
4. Click **Create company**.

## Add a contact
1. Go to [Contacts](/crm/contacts) and click **New contact**.
2. Fill in the name, the company, email, phone and **Country**, then save.
3. Or open a company, go to its **Contacts** tab and click **Contact** to add a person to that company.

## What the company page shows
The company page is the full customer view.
- **Overview**: recent deals, the **About** text, **Details** and **Tags**.
- **Contacts**, **Deals**, **Activity** and **Notes** tabs.
- **Tasks**: tasks linked to the company. Click **Task** to add a follow-up that is linked to it.
- **Projects**, **Proposals** and **Contracts**: the company's records, each with a button to start a new one for this customer.
- **Billing**: the outstanding balance, payment terms and invoices. Click **Invoice** to bill the company, or **Create billing profile** if it has none yet.
- **Tickets**: the company's support tickets. Switch between **Open** and **All**. Click **Ticket** to open a ticket for the company.
- A **Billing** panel on the side with the billing profile and outstanding balance.
- Use **Deal** in the header to start a deal for the company.

You only see a tab if you can see that kind of record. For example, **Billing** needs permission to see invoices.

## What the contact page shows
- **Activity**, **Deals** and **Notes** for the person. On **Deals**, click **Deal** to start a deal with the contact and their company filled in.
- **Tasks**: tasks linked to the contact. Click **Task** to add a follow-up for them.
- **Tickets**: support tickets this person raised. Click **Ticket** to open one for them: the requester and company are filled in.
- **Vault**: logins, API keys and SSH keys that belong to this person, encrypted like the rest of the [vault](/files/vault). Click **Credential** to add one (it is filed under the contact and their company). **Reveal** is logged; use **Access** in a row's menu to share it.
- **Invite to client portal** in the **More actions** menu (⋯) sends the contact an invitation to the client portal of their company. It needs permission to manage portal users, a company and an email.
- **Projects**, **Proposals**, **Contracts** and **Billing**: these belong to the customer company, so the tabs show the records of the contact's company. A line at the top names the company. Proposals also show who each one is addressed to.
- If the contact has no company, these tabs say so. Edit the contact and pick a company to see them. Proposals addressed to the contact still appear.

## Good to know
- If the new record looks like an existing one, the app warns you. It only compares with records you can see. Click **Create anyway** to keep both, or [merge duplicates](/guide/crm/merge-crm-duplicates) later.
- **Country** on new companies and contacts starts as your organization's country. Type in the list to find another one.
- Choosing someone else as **Owner** (or, for a company, **Account manager**) when you create a record needs the **Assign** permission for companies or contacts.
- Archived companies and contacts are hidden from lists and pickers. Their deals and history stay. To bring one back, set the list filter to **Archived**, open the record and pick **Restore** in the **More actions** menu (⋯), or select rows and click **Restore**.
- Deleting a company or contact moves it to the [CRM trash](/crm/trash), where it can be restored until the trash period ends (30 days by default); then it is deleted permanently. Only companies without deals can be deleted. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Deleting a note (your own, or any note if you can delete the record) also moves it to the [CRM trash](/crm/trash). Restore the record first if it is in the trash too.
- Select several rows in a list to change them in bulk. **Owner**, **Lifecycle** and (for companies) **Type** are drop-down menus that apply your choice right away. **Tags** lists every tag with a tick when all selected rows have it and a dash when some do: click a tag to add it to all of them, or click a ticked one to remove it. **Archive** asks you to confirm.
- When a deal is won you can mark the company as a customer. Customer companies appear in the [client portal](/guide/client-portal/invite-a-client-to-the-portal).
