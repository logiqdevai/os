---
title: Manage a member
summary: Find a member, edit their job title and type, suspend or reactivate them, and reset their two-step verification.
order: 20
keywords: [member, user, employee, suspend, reactivate, disable user, job title, reset mfa, reset 2fa, lost phone, user list]
permissions: [users.members.read, users.members.manage]
mcp_tools: [users_members_list, users_members_get, users_members_suspend, users_members_reactivate, users_members_mfa_reset, users_members_update, users_members_module_access_set, users_members_module_access_reset]
related: [invite-members, assign-roles-to-a-member, offboard-or-remove-a-member, manage-member-sessions]
---

[Members](/admin/members) lists everyone in your organization, with their roles and where they work. Open a member to see and change their access.

## Before you start
You need permission to view members. To suspend, reactivate, change the profile or reset two-step verification, you need permission to manage members.

## Find a member
1. Go to [Members](/admin/members).
2. Search by name, email or title, or filter by status, type, branch or role.
3. Click a member to open their page. It has four tabs: **Roles & structure**, **Modules**, **Permissions** and **Profile**.

## Edit membership details
1. Open the member and go to the **Profile** tab.
2. Under **Membership**, change the **Type**, **Job title** or **Default branch**. The default branch only pre-fills new records; it never limits access.

The **Account** section shows their email, sign-in methods, last sign-in and when they joined. The person changes their name and photo themselves.

## Suspend or reactivate
1. Open the member and click **Suspend** (or use **Suspend** in the actions menu on the list).
2. Confirm. They lose access to this organization right away.
3. To give access back, click **Reactivate**.

## Reset two-step verification
Use this when a member lost their phone and has no recovery codes.

1. Open the member and go to the **Profile** tab.
2. Under **Sign-in methods**, click **Reset MFA** and confirm.

Their authenticator app and recovery codes stop working. If your organization requires two-step verification, they must set it up again at their next sign-in. They are notified and the reset is recorded in the [Audit log](/admin/audit).

## Good to know
- Suspending keeps their roles, so reactivating restores everything. To remove access for good, see [Offboard or remove a member](/guide/admin/offboard-or-remove-a-member).
- If People (HR) is on, **View employee** or **Create employee** links the member to their employee record.
