---
title: Find and filter projects
summary: Search the project list and filter it by status, health, priority, type, customer, contact, owner, member, tags, target date and start date.
order: 15
keywords: [project list, filter projects, search projects, overdue projects, my projects, projects by customer, projects by client, projects by contact, project tags, due this month]
permissions: [projects.projects.read]
mcp_tools: [projects_projects_list, projects_people_list]
related: [create-a-project, add-project-members, set-up-project-statuses-and-types, complete-and-close-a-project]
---

The [Projects](/projects) list shows every project in your scope. Search it, pick a stage, and combine filters to find
the projects you need.

## Before you start
- You need permission to read projects. You see the projects of your branches, teams and customers, plus the ones you own or are a member of.
- The **Customer** filter needs permission to read CRM companies, and the **Contact** filter permission to read CRM contacts.

## Steps
1. Go to [Projects](/projects).
2. Type in the search box to match a project name, code or customer.
3. Pick a stage in the stage list: **Active** (the default), **All stages**, **Planned**, **In progress**, **On hold**, **Completed** or **Archived**.
4. Click **Filter** and choose a filter, then a value:
   - **Status**: one of your project statuses.
   - **Health** and **Priority**: tick one or more values.
   - **Type**: one of your project types.
   - **Customer**: the client company. Type in the box to search.
   - **Contact**: a CRM contact who is a stakeholder of the project. Type in the box to search.
   - **Owner** and **Member**: **Me** or a person. Type in the box to search people.
   - **Tags**: tick one or more tags; projects with any of them are shown.
   - **Target date**: **Overdue**, **Due this week**, **Due this month**, **Due in the next 30 days**, **Due this quarter** or **No target date**.
   - **Start date**: **Started in the last 30 days**, **Starts this month**, **Starts next month** or **Starts in the next 90 days**.
5. Each filter shows as a chip under the search. Click its **×** to remove it, or **Clear all**.
6. Click **Starred** to see only the projects you starred, and switch between list and grid with the two buttons on the right.

## Good to know
- Filters are saved in the page address, so you can bookmark a filtered list or send the link to a colleague. They only see the projects their own access allows.
- **Overdue** only counts projects that are not completed or cancelled.
- Completed and cancelled projects are hidden under **Active**. Pick **All stages** or **Completed** to include them.
- Assistants and API clients filter with `projects_projects_list` (or `GET /projects`) and the fields `status_id`, `health`, `priority`, `type_id`, `company_id`, `contact_id`, `owner_id`, `member_id`, `tag_id`, `due`, `target_from`, `target_to`, `start_from` and `start_to`.
