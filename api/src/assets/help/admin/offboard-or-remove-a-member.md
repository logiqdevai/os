---
title: Offboard or remove a member
summary: Take access away when someone leaves - offboard to keep their history, or remove them permanently.
order: 25
keywords: [offboard, remove user, delete user, leaver, someone left, deactivate, fire, remove member, revoke access]
permissions: [users.members.offboard, users.members.remove]
mcp_tools: [users_members_removal_preview, users_members_remove, users_sessions_revoke_all, users_members_offboard]
related: [manage-a-member, manage-member-sessions, create-api-keys, run-an-access-review]
---

When someone leaves, take their access away. You have two options.

| | Offboard | Remove from organization |
| -- | -- | -- |
| Access | Ends right away | Ends right away |
| Roles, branches, teams, API keys | Removed | Removed |
| Membership | Kept, shown as **Offboarded** | Deleted, cannot be restored |
| Records they own | Stay in place | Stay in place |
| Coming back | **Reactivate**, then assign roles again | Must be invited again |

Use **Offboard** in most cases. It keeps a clear history of who the person was.

## Before you start
You need permission to offboard members, or to remove members for a permanent removal.

## Offboard a member
1. Go to [Members](/admin/members) and open the member.
2. Click **Offboard** and confirm.

## Remove a member permanently
1. Go to [Members](/admin/members) and open the member.
2. Click **Remove**.
3. Read the summary of what is **Deleted** and what **Stays**. If something blocks the removal, it is listed in red; fix it first.
4. Click **Remove permanently**.

Their user account itself stays, so they can still belong to other organizations.

## Good to know
- Before you offboard, consider reassigning their open work (tasks, deals, tickets) to a colleague.
- Check [Sessions](/admin/sessions) to make sure no device is still signed in. See [Manage member sessions](/guide/admin/manage-member-sessions).
- Check [API keys](/admin/api-keys) and [MCP](/admin/mcp) for keys or AI clients they created.
- Both actions are recorded in the [Audit log](/admin/audit).
