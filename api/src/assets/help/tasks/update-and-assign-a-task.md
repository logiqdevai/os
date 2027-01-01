---
title: Update, assign and follow a task
summary: Change a task's status, priority, type, assignees, labels, project, cycle, due date, repeat and estimate, and subscribe to its updates.
order: 20
keywords: [edit task, assign, reassign, owner, due date, priority, status, task type, bug, feature, estimate, points, watch, subscribe, blocked, take it]
permissions: [tasks.tasks.update, tasks.tasks.assign]
mcp_tools: [tasks_tasks_update, tasks_tasks_assign, tasks_tasks_get, tasks_tasks_activity, tasks_people_list]
related: [create-a-task, comment-on-a-task-and-add-files, plan-work-in-cycles, repeat-a-task]
---

Every change on a task saves as soon as you make it. Open a task by clicking it in any list or board — it opens in a side panel — or go to its own page by its ID.

## Before you start
- You need permission to edit tasks.
- To change who a task is assigned to, you also need permission to assign tasks. Without it you can only add yourself with **Take it**.
- Archived tasks can't be edited. Restore them first, see [Archive, restore or delete a task](/guide/tasks/archive-or-delete-a-task).

## Steps
1. Open [All tasks](/tasks/all) or [My tasks](/tasks) and click the task.
2. Click the title to rename it. Click the description to edit it.
3. Use the properties panel on the right:
   - **Status** — move the task through the team's workflow.
   - **Priority** — Urgent, High, Medium, Low or No priority.
   - **Type** — what kind of work it is (Task, Bug, Feature…), or **No type**.
   - **Assignees** — add or remove people. If you can't assign others, click **Take it** to add yourself.
   - **Labels** — click **Add labels** to tag the task.
   - **Project** and **Cycle** — plan the task into a project or a sprint.
   - **Due date** — overdue dates turn red until the task is done or canceled.
   - **Repeat** — make the task come back on a schedule. See [Repeat a task](/guide/tasks/repeat-a-task).
   - **Estimate** — story points.
   - **Customer** — turn on **Visible in portal** to show the task to the client in the client portal.
   - **Blocked** — flag the task as blocked.
4. Click **Subscribe** at the bottom of the panel to get notified about changes. Click **Unsubscribe** to stop.

## Good to know
- The side panel below the properties shows the reporter, when the task was created and updated, its team and milestone, and the record it was created from (for example a support ticket).
- A workflow can limit which statuses a task can move to next. If a status change is refused, ask an admin to check the team's workflow in [Task setup](/tasks/settings).
- The **Activity** section at the bottom lists status changes, assignments, comments and other events on the task.
- Use **Copy link** in the **…** menu at the top of the task to share it.
