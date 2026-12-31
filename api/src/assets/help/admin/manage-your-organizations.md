---
title: See, switch and remove your organizations
summary: The Organizations page lists every organization you belong to. Switch to one, start a new one or remove one you own.
order: 15
keywords: [organizations, workspaces, remove organization, delete organization, close organization, switch organization, change organization, list organizations]
permissions: [organizations.organization.delete]
mcp_tools: [organizations_organization_delete]
related: [create-an-organization, switch-organization-or-client-portal, edit-organization-profile, delete-your-account]
---

The [Organizations](/admin/organizations) page shows every organization you belong to, with your roles, the number of members and when it was created. From there you switch organizations, start a new one and remove one you no longer need.

## Switch organization
1. Go to [Organizations](/admin/organizations).
2. Click **Switch** next to the organization you want to open. The one you are in shows **Current** and **You are here**.

You can also switch from the account menu, see [Switch organization or client portal](/guide/getting-started/switch-organization-or-client-portal).

## Start a new organization
Click **New organization**. You can start empty or copy the setup and data of one of your organizations. See [Create an organization](/guide/getting-started/create-an-organization).

## Remove an organization
1. Go to [Organizations](/admin/organizations).
2. Click **⋯** next to the organization, then **Remove organization**.
3. Type the organization's name to confirm and click **Remove organization**.

If you removed the organization you were in, the app opens another of your organizations.

## Before you start
- Removing needs the permission to delete the organization. Only the **Owner** role has it.
- You must belong to at least one other organization. When you have only one, **Remove organization** is not shown.
- Export anything you need first. Removal cannot be undone.

## Good to know
- Removal applies to everyone at once: the organization leaves every member's list, and its API keys and AI agent connections stop working.
- Its files (documents, imports, exports, logos) are deleted from storage within minutes.
- All its other data (records, settings, members, history) is erased for good 7 days later.
- The audit log of the organization records who removed it and when.
- An organization created as a copy shows **Created from** *organization* under its name. Expand it to see what was copied.
