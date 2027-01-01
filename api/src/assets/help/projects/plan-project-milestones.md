---
title: Plan milestones on a project
summary: Add dated checkpoints to a project, mark billing milestones and share milestones with the customer.
order: 30
keywords: [milestone, checkpoint, phase, deadline, billing milestone, due date]
permissions: [projects.milestones.manage]
mcp_tools: [projects_milestones_list, projects_milestones_create, projects_milestones_update, projects_project_milestones_list, projects_milestones_get, projects_milestones_complete, projects_milestones_delete, projects_workstreams_list, projects_workstreams_get, projects_workstreams_create, projects_workstreams_update, projects_workstreams_delete]
related: [plan-project-timeline-and-workload, track-project-deliverables, create-a-project-template, restore-from-the-trash]
---

Milestones are the checkpoints of a project, such as "Design sign-off" or "Launch". Tasks and deliverables can be linked
to a milestone, and a billing milestone tells Billing that an invoice can be raised.

## Before you start
- You need permission to manage milestones.

## Add a milestone
1. Go to [All projects](/projects) and open the project.
2. Open the **Milestones** tab and click **Add milestone**.
3. Enter the **Name**, **Planned date**, **Status** and **Owner**, and optionally a **Description**.
4. Turn on **Visible in the customer portal** if the customer should see it.
5. Turn on **Billing milestone (notifies Billing when completed)** if finishing it should trigger an invoice.
6. Click **Add milestone**.

## Complete, edit or delete a milestone
- Open the row's **…** menu and choose **Complete**. A billing milestone notifies Billing when you confirm.
- Click a row (or choose **Edit**) to change it. Changes save automatically; click **Done** to close.
- Choose **Delete** to move it to the [Projects trash](/projects/trash). Its tasks and deliverables keep the link while
  it is in the trash, so a restore brings everything back. When it is deleted permanently, they stay without a
  milestone. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

## See milestones across projects
[Milestones](/projects/milestones) lists open milestones from every project you can see. Use **Overdue** and **Billing**
to filter, and search by milestone or project name.

## Good to know
- Overdue planned dates show in red.
- Milestones appear as diamonds on the project's **Timeline** tab and on the portfolio [Timeline](/projects/timeline),
  where you can drag them to a new date.
- Milestone statuses are **Planned**, **In progress**, **At risk**, **Completed** and **Cancelled**.
