---
title: Use list and board views, filters and saved views
summary: Switch between list and board, filter and group tasks, choose visible properties and save views to reuse or share.
order: 50
keywords: [board, kanban, list view, filter, group by, sort, saved view, my tasks, columns, drag and drop, show completed, archived, task type, sub-tasks, nested, progress]
permissions: [tasks.tasks.read, tasks.tasks.update, platform.saved_views.manage_shared]
mcp_tools: [tasks_tasks_list, tasks_tasks_lookup, tasks_tasks_board, tasks_tasks_move]
related: [bulk-edit-tasks, create-a-task, update-and-assign-a-task, archive-or-delete-a-task]
---

[All tasks](/tasks/all) is the main place to browse work. It shows tasks as a **List** or a **Board**, and everything you set is kept in the page address, so you can bookmark or share it. [My tasks](/tasks) shows only what is assigned to you, with the same toolbar: filters, project picker and display options.

## Switch between list and board
1. Open [All tasks](/tasks/all).
2. Click **List** or **Board** next to the page title.

In the **List**, sub-tasks sit under their parent task, indented. Click the arrow before a parent to fold or unfold its sub-tasks (or press the right and left arrow keys on the row). A parent shows a small ring with how many of its sub-tasks are done, such as **2/5**; canceled sub-tasks are not counted. A sub-task whose parent is not in the list, because of a filter or a different group, shows as a normal row.

On the **Board**, each column is a status of one team's workflow. Pick the team in the team selector in the toolbar. Drag a card to another column to change its status, or use the card's **…** menu and choose a status under **Move to**. Moving cards needs permission to edit tasks.

## Filter tasks
1. Type in the search box to find tasks by title or ID (for example `WEB-142`).
2. Click **Filter** and choose a field: **Status**, **Priority**, **Assignee**, **Team**, **Type**, **Labels** or **Due date**. You can tick several values for status, priority and labels. On [My tasks](/tasks) there is no assignee filter.
3. Use the project picker in the toolbar to show one project's tasks.

Active filters show as chips under the toolbar. Click the **×** on a chip to remove it, or **Clear** to remove all.

## Change the display
Click **Display** to set:
- **Grouping** (list only) — status, priority, project, assignee or no grouping.
- **Ordering** (list only) — priority, last updated, created, due date, number or title, ascending or descending. On a board, cards are ordered by dragging.
- **Show completed tasks** — done and canceled tasks are hidden by default.
- **Show sub-tasks** — turn off to list top-level tasks only.
- **Archived tasks only** — show archived tasks instead (always as a list), so you can open and restore them.
- **Properties** — click to hide or show priority, ID, status, type, labels, project, due date, sub-tasks and assignee.

A repeating task and the copies it makes show a small repeat icon: next to the title in lists, and next to the task ID on board cards. Hover it to see which one it is.

## Save a view
1. Set up the filters and display you want.
2. Open the saved views menu in the toolbar (it shows **All tasks** when no view is applied) and click **Save as new view…**.
3. Enter a **Name** and choose who it is **Visible to**. Turn on **Open this view by default** if you like.
4. Click **Save**.

Saved views appear in the menu and under **Views** in the Tasks sidebar. Use **Update "…"** to save changes to the current view, **Rename or share…** to change it, or **Delete view** to remove it.

## Good to know
- Sharing views with a team or the whole organization needs permission to manage shared views.
- A saved view never shows more than you are allowed to see.
- On [My tasks](/tasks) turn on **Show completed tasks** under **Display** to see your done tasks too. Saved views are on [All tasks](/tasks/all) only.
