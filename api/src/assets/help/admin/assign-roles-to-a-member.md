---
title: Assign roles to a member
summary: Give a member a role for the whole organization, one branch or one team, permanently or until a date.
order: 30
keywords: [role, give access, permissions, make admin, promote, scope, temporary access, branch access, team access]
permissions: [users.roles.assign, users.members.read, organizations.branches.members.manage, organizations.teams.members.manage]
mcp_tools: [users_roles_assign, users_roles_list, users_members_get, users_roles_unassign]
related: [create-a-custom-role, add-a-permission-exception, check-someones-access, set-up-teams, set-up-branches]
---

A role is a bundle of permissions. What a member can do comes from their roles, and where they can do it comes from each role's scope.

## Before you start
- You need permission to assign roles.
- You can only give roles whose permissions you hold yourself.

## Steps
1. Go to [Members](/admin/members) and open the member.
2. On the **Roles & structure** tab, click **Assign role**.
3. Pick the **Role**.
4. Under **Applies to**, choose where it works:
   - **Whole organization**
   - **One branch**
   - **Branch and its children**
   - **One team**

   Then pick the branch or team.
5. For temporary access, set **Ends on (optional)**. Leave it empty for permanent access.
6. Add a **Reason (optional)**. It is shown in the audit log.
7. Click **Assign role**.

The member gets the new access right away. To take a role away, click **Remove** next to it.

## Branches and teams
On the same tab you can also:
- **Add to branch** and **Make primary** for their main branch.
- **Add to team**.

Membership of a branch or team matters when roles are scoped to it.

## Good to know
- A member without any role cannot do anything in the organization.
- Temporary roles end automatically on their end date.
- To see the full result, open the **Permissions** tab: **Effective permissions** lists every permission the member has now.
- To cover someone's absence, a [delegation](/guide/admin/delegate-permissions) is often better than a temporary role.
