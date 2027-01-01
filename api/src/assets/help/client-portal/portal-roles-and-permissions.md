---
title: Choose portal roles for client users
summary: Understand the customer portal roles, such as Customer Owner, Finance or Legal, and change a client user's role.
order: 40
keywords: [portal role, client permissions, customer role, who can pay, who can sign, restrict client, access level]
permissions: [portal.users.manage, portal.settings.manage]
mcp_tools: [portal_users_read, portal_roles_list]
related: [invite-a-client-to-the-portal, manage-portal-users, what-clients-see-in-the-portal]
---

Every portal user has one customer role. The role decides what they may do in the portal. Portal features (in the
settings) still decide which sections exist at all.

## The standard customer roles
| Role | For | Can |
| -- | -- | -- |
| Customer Owner | The main client contact | Everything in the portal, including managing the client's portal users |
| Customer Administrator | Someone who manages access | Manage portal users and settings, see projects, requests, documents, proposals, contracts and invoices, approve deliverables. Cannot sign or pay unless also granted |
| Customer Manager | Day-to-day project contact | Projects, deliverable approvals, requests, documents, messages, view proposals and contracts |
| Customer Finance | Accounts payable | See and pay invoices, manage subscriptions, view proposals, contracts and documents |
| Customer Legal | Whoever signs | Review and accept proposals, sign contracts, documents and messages |
| Customer Viewer | Read-only access | View projects, requests, documents, proposals, contracts and invoices |

## Change a user's role
1. Go to [Portal users](/client-portal/users).
2. Open the actions menu (⋯) on the user and pick the new role under **Change role**.

## Set the default role
1. Go to [Settings & branding](/client-portal/settings).
2. Under **Access**, choose the **Default role for new portal users**.

## Good to know
- **Customer roles** in [Settings & branding](/client-portal/settings) shows what each role can do.
- Roles themselves are managed in [Roles](/admin/roles).
