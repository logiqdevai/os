---
title: Plan work in cycles (sprints)
summary: Create a time-boxed cycle for a team, add tasks to it, follow its burndown and complete it with carry-over.
order: 80
keywords: [sprint, cycle, iteration, scrum, burndown, velocity, carry over, plan sprint]
permissions: [tasks.cycles.manage, tasks.tasks.update]
mcp_tools: [tasks_cycles_list, tasks_tasks_update, tasks_cycles_get, tasks_cycles_create, tasks_cycles_update, tasks_cycles_complete]
related: [update-and-assign-a-task, task-workload-and-reports]
---

Cycles are time-boxed sprints, numbered per team. They show progress, points done and a burndown, and carry unfinished work over when you close them.

## Before you start
- You need permission to manage cycles to create, start and complete them.
- Adding tasks to a cycle needs permission to edit tasks.

## Create a cycle
1. Open [Cycles](/tasks/cycles) and click **New cycle**.
2. Choose the **Team** and the **Starts** and **Ends** dates (two weeks from today by default).
3. Optionally add a **Name** and a **Goal**.
4. Click **Create cycle**. It starts as **Upcoming**.

## Add tasks to the cycle
1. Open a task of that team.
2. In the properties panel, set **Cycle** to the new cycle.

Only upcoming and active cycles of the task's team are offered.

## Run and complete the cycle
1. Open the cycle from [Cycles](/tasks/cycles) and click **Start cycle**. It becomes **Active**.
2. Follow the **Progress**, **In progress**, **Points done** and **Remaining** figures and the **Burndown** chart. The tasks are listed below, grouped by status.
3. When the cycle ends, click **Complete cycle**.
4. If tasks are not done, choose **Move to the next cycle** or **Move back to the backlog**, then click **Complete cycle**.

## Good to know
- Filter the cycles list by team with the team selector.
- Before a cycle starts, check [Workload](/tasks/workload) to balance work between people.
- [Reports](/tasks/reports) shows a cycle burn-up for any cycle.
