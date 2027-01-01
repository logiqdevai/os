---
title: Add sub-tasks, checklists and linked tasks
summary: Break a task into sub-tasks or a checklist, and link it to tasks that block it, relate to it or duplicate it.
order: 30
keywords: [subtask, sub-task, child task, checklist, dependency, dependencies, blocks, blocked by, related, duplicate, link tasks]
permissions: [tasks.tasks.create, tasks.tasks.update]
mcp_tools: [tasks_tasks_create, tasks_tasks_update, tasks_tasks_get, tasks_checklist_items_create, tasks_checklist_items_update, tasks_checklist_items_delete, tasks_dependencies_create, tasks_dependencies_delete]
related: [create-a-task, update-and-assign-a-task]
---

Use **sub-tasks** when parts of the work need their own owner and status, a **checklist** for quick steps inside one task, and **links** to show how tasks depend on each other.

## Before you start
- You need permission to edit tasks. Adding sub-tasks also needs permission to create tasks.

## Add sub-tasks
1. Open the task from [All tasks](/tasks/all).
2. In the **Sub-tasks** section, click **Add**.
3. Type a **Sub-task title** and press **Enter** (or click **Add**). The box stays open for the next one; press **Esc** to close it.

Sub-tasks get the parent's team and project. Each one is a full task with its own ID — click it to open it. The section header shows how many are done (for example `2/5`).

## Add a checklist
1. In the **Checklist** section, type in **Add an item…** and click **Add**.
2. Tick an item to mark it done. Use the **×** next to an item to remove it.

## Link tasks
1. In the **Links** section, click **Link task**.
2. Choose the link type: **Blocks**, **Related to** or **Duplicate of**.
3. Search by ID or title in **Find a task…** and pick the task.

The other task shows the reverse link — **Blocked by**, **Related to** or **Duplicated by**. Click the **×** on a link to remove it.

## Good to know
- Deleting a parent task keeps its sub-tasks. While the parent is in the trash they show no parent; when it is deleted permanently they become top-level tasks.
- Links are informational. To mark a task as blocked, also turn on **Blocked** in the properties panel — blocked tasks are counted in [Reports](/tasks/reports).
