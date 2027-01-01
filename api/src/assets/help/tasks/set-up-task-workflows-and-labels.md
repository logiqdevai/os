---
title: Set up task statuses, types and labels
summary: Define each team's workflow of statuses and allowed moves, and manage the task types and labels shared by your organization.
order: 100
keywords: [workflow, archived status, restore status, restore label, unarchive, statuses, custom status, columns, transitions, labels, tags, task types, settings, configure tasks, setup]
permissions: [tasks.workflows.manage]
mcp_tools: [tasks_workflows_read, tasks_statuses_list, tasks_statuses_create, tasks_statuses_reorder, tasks_statuses_update, tasks_statuses_archive, tasks_types_create, tasks_types_update, tasks_types_archive, tasks_labels_list, tasks_labels_create, tasks_labels_update, tasks_labels_archive]
related: [task-list-and-board-views, update-and-assign-a-task]
---

Each team has its own workflow — the statuses its tasks move through, which are also the columns of its board. Types and labels are shared by the whole organization.

## Before you start
- You need permission to manage task workflows (statuses, types, labels and transitions).

## Change a team's workflow
1. Open [Task setup](/tasks/settings). The **Workflows** tab opens first.
2. Pick the team in the selector, or **Organization (no team)** for tasks without a team.
3. Click **Add status**. Enter a **Name**, choose a **Category** (Backlog, Todo, In progress, In review, Blocked, Done or Canceled) and a **Color**.
4. Under **Can move to**, pick the statuses a task may move to next. Leave all unselected to allow any move.
5. Turn on **Default for new tasks** if new tasks should start here.
6. Click **Add status**.

Use the arrows to change the order, and the pencil to edit a status (changes save automatically; click **Done** to close).

## Archive a status
1. Click the archive button on the status.
2. If tasks use it, choose the status they move to.
3. Click **Archive status**.

To bring a status back, turn on **Show archived** and click its restore icon. Tasks that moved away stay in their new
status.

## Manage types and labels
1. Open the **Types** tab. Type a name (for example "Spike") and click **Add**. Use the archive button to archive a type.
2. Open the **Labels** tab. Type a name, pick a color and click **Add**.
3. Click a label's name to rename it, change its color in the table, or archive it.
4. To restore an archived type or label, turn on **Show archived** on its tab and click the restore icon.

## Good to know
- The category of a status drives boards, reports and cycle progress. For example, tasks in a Done-category status count as completed.
- Archived labels are no longer offered in the task filters.
