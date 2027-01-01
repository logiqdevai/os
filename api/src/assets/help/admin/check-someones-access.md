---
title: Check someone's access
summary: Use Simulate access to see whether a member may do something, and exactly why or why not.
order: 45
keywords: [simulate, why can't, access denied, permission check, troubleshoot access, can they, explain permissions, not allowed]
permissions: [users.permissions.simulate, users.permissions.read]
mcp_tools: [users_permissions_simulate, users_members_effective_permissions_get]
related: [assign-roles-to-a-member, add-a-permission-exception, turn-modules-on-or-off]
---

When someone says "I can't see it" or you wonder "can they do that?", check it instead of guessing. Simulate access never changes anything.

## Before you start
You need permission to simulate access.

## Steps
1. Go to [Simulate access](/admin/simulate).
2. Pick the **Member**.
3. Pick the **Permission**, for example the one to create invoices.
4. Optionally choose **On a record in branch** to test a record in a specific branch, or keep **Any record**.
5. Click **Check access**.

The result explains every step under **How it was decided**: membership, module access, roles, exceptions, denies and scope. **Sources** lists the roles or exceptions that give the permission.

## Common reasons for "no"
- **The membership is not active** - the member is suspended or offboarded.
- **The module is disabled for the organization or this member** - see [Turn modules on or off](/guide/admin/turn-modules-on-or-off).
- **An explicit deny blocks it (deny always wins)** - see [Add a permission exception](/guide/admin/add-a-permission-exception).
- **No role or grant gives this permission** - assign a role that includes it.
- **Allowed, but not for this record (outside the scope)** - their role is limited to another branch or team.

## Good to know
- To look up what a permission key means, use the [Permission catalog](/admin/permissions). Filter by module or show **Sensitive only**.
