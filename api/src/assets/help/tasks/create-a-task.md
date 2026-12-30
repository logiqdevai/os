---
title: Create a task
summary: Add a task from the Tasks app, a project or anywhere in Tasks with the C shortcut, and set its team, status, type, assignee and project.
order: 10
keywords: [new task, add task, to-do, todo, issue, ticket, quick create, shortcut, task type, bug, feature]
permissions: [tasks.tasks.create, tasks.tasks.assign]
mcp_tools: [tasks_tasks_create, tasks_workflows_read, tasks_types_list]
related: [companies-and-contacts, update-and-assign-a-task, subtasks-checklists-and-linked-tasks, task-list-and-board-views, repeat-a-task]
---

A task is one piece of work with a status, an owner and an optional due date. Every task gets a short ID from its team (for example `WEB-142`) that you can search for and share.

## Before you start
- You need permission to create tasks.
- To assign a task to someone else, you also need permission to assign tasks. Without it you can only assign the task to yourself.

## Steps
1. Open [Tasks](/tasks) and click **New task**. You can also press **C** anywhere in the Tasks app (outside a text field), or open [New task](/tasks/new) directly.
2. In the **New task** dialog, pick the team in the chip at the top left. The team decides the task ID prefix and which statuses you can choose.
3. Type a **Task title** and, if you like, a description.
4. Set the properties in the row of pills under the description:
   - **Status** — starts at the team's default status.
   - **Priority** — Urgent, High, Medium, Low or No priority.
   - **Type** — Task, Bug, Feature, Improvement, Chore or a type your organization added. It starts on the default type; choose **No type** to leave it empty.
   - **Assignees** — pick one or more people. If you can't assign others, click **Assign to me**.
   - **Project** — link the task to a project.
   - **Labels** — tag the task.
   - **More properties** (the **…** button) — **Due date** and **Estimate (points)**.
5. Click **Create task**, or press **Ctrl+Enter** (**⌘+Enter** on Mac).

The dialog stays open with your properties kept, so you can type the next task right away. A notice confirms each task with an **Open** button.

## Create a task inside a project
1. Go to [Projects](/projects) and open the project.
2. Open the **Tasks** tab and click **New task**. The project is filled in for you.

## Create a follow-up for a customer
1. Open a company or contact in CRM and go to the **Tasks** tab.
2. Click **Task**, fill in the task and save.
3. The task is linked to that company or contact. It shows in their **Tasks** tab, and the task page shows **Linked to** with the customer's name.

You need permission to see that company or contact to link a task to it.

## Good to know
- On a board you can also click the **+** at the top of a status column to create a task straight into that status.
- Tasks without a team use the organization's default workflow and show "No team".
- Assigned tasks show up for that person under [My tasks](/tasks).
- Types are managed in [Task setup](/tasks/settings). See [Set up task statuses, types and labels](/guide/tasks/set-up-task-workflows-and-labels).
- To make a task come back every day, week or month, open it after creating it and set **Repeat**. See [Repeat a task](/guide/tasks/repeat-a-task).
