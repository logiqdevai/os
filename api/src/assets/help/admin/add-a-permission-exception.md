---
title: Add a permission exception
summary: Allow or deny one permission for one member, outside their roles. A deny always wins.
order: 40
keywords: [grant, deny, block permission, exception, override, one permission, extra access, explicit deny]
permissions: [users.permissions.grant, users.permissions.read]
mcp_tools: [users_permissions_grant, users_permissions_list, users_permission_grants_list, users_permission_grants_revoke]
related: [assign-roles-to-a-member, check-someones-access, create-a-custom-role]
---

Sometimes one person needs one extra permission, or must be blocked from one thing their role allows. Use an exception instead of creating a new role.

## Before you start
You need permission to grant permissions. You can only allow permissions you hold yourself.

## Steps
1. Go to [Members](/admin/members) and open the member.
2. Open the **Permissions** tab and click **Add exception**.
3. Pick the **Permission**.
4. Choose the **Effect**: **Allow**, or **Deny (always wins)**.
5. Optionally set **Ends on (optional)** for a temporary exception.
6. Explain **Why this exception exists** in **Reason**.
7. Click **Allow** or **Deny**. The change applies right away.

To undo an exception, click **Remove** next to it under **Exceptions**. Access goes back to what the member's roles give.

## Good to know
- A deny beats every role, every allow and every delegation. Permissions blocked this way show **Blocked by a deny** under **Effective permissions**.
- If many people need the same exception, a custom role is easier to manage.
- Exceptions are reviewed in [access reviews](/guide/admin/run-an-access-review) and recorded in the [Audit log](/admin/audit).
