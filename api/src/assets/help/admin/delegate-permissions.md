---
title: Delegate permissions during an absence
summary: Hand selected permissions to a colleague for a set period and scope, for example to cover approvals during a holiday.
order: 65
keywords: [delegation, holiday cover, vacation, out of office, leave, stand in, deputy, approve on behalf, temporary access]
permissions: [users.delegations.manage]
mcp_tools: [users_delegations_create, users_delegations_list, users_delegations_revoke, users_delegations_get]
related: [assign-roles-to-a-member, add-a-permission-exception, review-the-audit-log]
---

A delegation hands some of one person's permissions to someone else, for a limited time. Use it to cover holidays or leave, for example so a colleague can approve timesheets or expenses while you are away.

## Before you start
You need permission to manage delegations. You can only delegate permissions you hold yourself.

## Steps
1. Go to [Delegations](/admin/delegations) and click **New delegation**.
2. Under **Delegate**, pick **Who takes over**.
3. Under **On behalf of**, pick the person whose responsibilities are handed over.
4. Add **Permissions** with **Add permission**, and optionally whole **Roles (optional)** with **Add role**. A role passes on every permission of the role that the delegator holds.
5. Under **Where**, choose the scope, such as the whole organization or one branch.
6. Set **Starts** and **Ends (inclusive)**.
7. Enter a **Reason**, for example `Holiday cover`.
8. Click **Create delegation**.

The delegate gets only these permissions, only in this scope, only during the period. They cannot delegate them further.

## End a delegation early
In [Delegations](/admin/delegations), open the row's actions and click **Revoke now**. The delegated permissions stop working right away.

## Good to know
- Status is shown as **Scheduled**, **Active**, **Expired** or **Revoked**, based on the dates.
- Owner-only actions cannot be delegated.
- Every change is recorded in the [Audit log](/admin/audit).
