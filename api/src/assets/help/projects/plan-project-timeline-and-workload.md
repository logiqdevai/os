---
title: Plan on the timeline and check workload
summary: See projects and milestones on a Gantt timeline, drag to reschedule, and check who is overbooked.
order: 35
keywords: [gantt, timeline, roadmap, schedule, reschedule, dependencies, workload, capacity, allocation, overbooked]
permissions: [projects.projects.update, projects.milestones.manage, projects.portfolio.read]
mcp_tools: [projects_timeline_read, projects_project_timeline_read, projects_workload_read, projects_workstreams_update, projects_dependencies_list]
related: [plan-project-milestones, add-project-members]
---

The timeline shows every project from planned start to target completion, with milestones as diamonds and dependencies
as arrows. Workload shows how much of each person's time is planned across projects.

## Portfolio timeline
1. Go to [Timeline](/projects/timeline).
2. Use the grouping menu to group by customer, owner or status, and the zoom menu for **Weeks**, **Months** or
   **Quarters**.
3. Turn on **Workstreams** to show workstream bars, or **Completed** to include finished projects.
4. Drag a project bar or a milestone to move its dates.

Bars are coloured by project health. Projects without planned dates are listed under "Unscheduled — no planned dates".

## One project's timeline
1. Open the project from [All projects](/projects) and open the **Timeline** tab.
2. You see the project bar, each workstream with its milestones and dated tasks, and then items without a workstream.
3. Turn on **Show done tasks** to include finished tasks.
4. Tasks without dates are listed at the bottom; use **Set dates…** from the row menu to schedule them.

## Check workload
1. Go to [Workload](/projects/workload).
2. Choose the period with **From** and **To**.
3. Each person's planned allocation across projects is shown. Anyone above 100% is marked **Overbooked**.

## Good to know
- Moving project dates needs permission to edit projects; moving milestones needs permission to manage milestones.
  Task rows need permission to see and edit tasks.
- Allocation comes from the **Allocation %** you set when you [add people to a project](/guide/projects/add-project-members).
- Workload needs permission to view the portfolio or to manage project members.
- On small screens the timeline becomes a list grouped by month.
