---
title: Add people to a project
summary: Add members with a role and allocation so they can see the project and show up in workload planning.
order: 20
keywords: [project team, members, add person, allocation, staffing, project role, access]
permissions: [projects.members.manage, projects.projects.manage_members]
mcp_tools: [projects_members_list, projects_people_list, projects_members_add, projects_members_update, projects_members_remove, projects_allocations_list, projects_allocations_get, projects_allocations_create, projects_allocations_update, projects_allocations_delete]
related: [create-a-project, plan-project-timeline-and-workload]
---

Project members are the people working on the project. Being a member gives a person access to the project even when
they can't see every project in the organization.

## Before you start
- You need permission to manage project members.

## Steps
1. Go to [All projects](/projects) and open the project.
2. Open the **Members** tab.
3. Click **Add member**.
4. Choose the **Person**. Optionally enter a **Role on the project** (for example "Developer") and an **Allocation %**.
5. Click **Add member**.

To remove someone, click the bin icon on their row and confirm with **Remove**.

## Good to know
- The project manager can't be removed from the member list. Change the project manager on the **Settings** tab first.
- People you remove keep their tasks but lose any access that came only from this membership.
- **Role on the project** is a free-text label. It doesn't change the person's permissions.
- **Allocation %** feeds [Workload](/projects/workload), where anyone above 100% across projects is marked **Overbooked**.
- The **Team** card on the project's **Overview** tab lists the members. Its **Manage** button opens the **Members** tab.
