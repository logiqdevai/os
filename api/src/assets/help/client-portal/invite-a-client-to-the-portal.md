---
title: Invite a client to the portal
summary: Give people from a customer company access to the client portal by inviting their CRM contacts with a portal role.
order: 10
keywords: [invite client, customer login, portal access, give client access, add portal user, client account]
permissions: [portal.users.manage, portal.users.read]
mcp_tools: [portal_clients_read, portal_client_contacts_read, portal_invitations_manage, portal_roles_list, portal_invitations_list, portal_invitations_resend, portal_invitations_cancel]
related: [portal-roles-and-permissions, manage-portal-users, what-clients-see-in-the-portal, enable-the-portal-for-a-client]
---

Clients join the portal by invitation. You invite the people of a customer company, picked from its contacts in the
CRM. Each person gets a link to create their portal account, or to sign in if they already have one.

## Before you start
- You need permission to invite client portal users.
- The client must be a company in the CRM with the type **Customer**. Only customers appear under [Clients](/client-portal/clients).
- The people must be contacts of that company with an email address. Add them in [Contacts](/crm/contacts) first if needed.

## Steps
1. Go to [Portal users](/client-portal/users) and click **Invite**. (Or open the client in [Clients](/client-portal/clients) and click **Invite** there.)
   To invite one person, open their contact in the [CRM](/crm/contacts) and pick **Invite to client portal** in the
   **More actions** menu (⋯). The client and the contact are picked for you. The contact needs a company and an email.
2. Pick the **Client**.
3. Under **Contacts**, tick the people to invite. Contacts already in the portal, already invited or without an email cannot be picked.
4. For each person, keep **Default role** or choose a portal role, such as Customer Finance for someone who pays invoices.
5. Optional: write a **Personal message**.
6. Click **Invite N people**.

The dialog shows a link for each person. Links are shown only once. Each link works once and only for its email address.

## Good to know
- If the portal is switched off for the client, switch it on first with **Enable portal** on the client page.
- Pending invitations are on the **Invitations** tab of [Portal users](/client-portal/users). Use **Resend** or **Cancel invitation** there.
- If the client has no contacts, the dialog offers **Open company** so you can add them in the CRM.
