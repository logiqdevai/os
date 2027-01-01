---
title: Set up teams
summary: Create teams, departments and business units, add members and limit roles to a team.
order: 55
keywords: [team, department, business unit, group, create team, task prefix, team lead, team members]
permissions: [organizations.teams.read, organizations.teams.manage, organizations.teams.members.manage]
mcp_tools: [organizations_teams_list, organizations_teams_get, organizations_teams_create, organizations_teams_archive, organizations_teams_restore, organizations_teams_update, organizations_teams_members_add, organizations_teams_members_remove]
related: [set-up-branches, assign-roles-to-a-member, invite-members]
---

Teams group members for assignment and access. A role can be limited to one team, and a team can give task ids a prefix, such as `WEB-142`.

## Before you start
You need permission to manage teams. To add or remove team members, you need permission to manage team members.

## Create a team
1. Go to [Teams](/admin/teams) and click **New team**.
2. Enter the **Name**, for example `Web team`.
3. Pick the **Kind**: **Team**, **Department**, **Business unit** or **Project team**.
4. Optionally pick a **Branch** if the team belongs to one office, or keep **Whole organization**.
5. Optionally set a **Task key**, a short prefix for task ids such as `WEB`.
6. Add a **Description** and click **Create team**.

## Add members
1. Open the team.
2. Under **Members**, use **Add a member…** and click **Add**.
3. To remove someone, click the remove button next to them. Roles scoped to this team stop applying to them.

You can also add a member to a team from their member page, with **Add to team**.

## Archive or restore a team
In [Teams](/admin/teams), open the row's actions and click **Archive**. Archived teams are hidden from pickers. Members keep their other teams.

To bring a team back, pick **Archived** in the filter on [Teams](/admin/teams), then choose **Restore** in the row's actions, or open the team and click **Restore**.

## Good to know
- To give someone a role only for this team, assign the role with **One team** as the scope. See [Assign roles to a member](/guide/admin/assign-roles-to-a-member).
