---
title: Change many tasks at once
summary: Select several tasks in a list to set their priority, assign them, archive or restore them, or move them to the trash in one go.
order: 60
keywords: [bulk edit, bulk update, multi select, select all, mass assign, bulk delete, bulk archive, bulk restore]
permissions: [tasks.bulk.execute, tasks.tasks.archive, tasks.tasks.delete]
mcp_tools: [tasks_bulk_execute]
related: [task-list-and-board-views, archive-or-delete-a-task, restore-from-the-trash]
---

Bulk actions save time when you triage a backlog or hand work over to someone else.

## Before you start
- You need permission to run bulk actions on tasks. Archiving or restoring in bulk also needs permission to archive tasks, and deleting needs permission to delete tasks.
- Bulk actions work in list layout, on [All tasks](/tasks/all) and [My tasks](/tasks).

## Steps
1. Open [All tasks](/tasks/all) in **List** layout and filter down to the tasks you want.
2. Hover a row and tick its checkbox. To pick a whole group, tick the checkbox in the group header.
3. In the bar at the bottom of the page, choose an action:
   - **Priority** — set one priority on all selected tasks.
   - **Assign** — give all selected tasks to one person, or choose **Unassign all**.
   - **Archive** — hide the tasks from lists and boards. Confirm with **Archive**.
   - **Restore** — in the archived view (**Display** › **Archived tasks only**), bring the selected tasks back to lists and boards.
   - **Delete** — move the tasks to the [Tasks trash](/tasks/trash), where you can restore them until the trash period ends. Confirm with **Move to trash**.
4. Click the **×** in the bar to clear the selection without changing anything.

## Good to know
- If some tasks can't be changed (for example because of your permissions or the workflow rules), the others are still changed and a message tells you how many failed.
- AI assistants and MCP clients can do more in bulk with `tasks_bulk_execute`: change status, cycle, project or due date, and add or remove labels, for up to 200 tasks at a time.
