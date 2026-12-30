---
title: Archive, restore or delete a task
summary: Hide a task you no longer need by archiving it, bring it back with Restore, or move it to the trash, where it can be restored until the trash period ends.
order: 70
keywords: [remove task, delete task, archive task, restore task, unarchive, archived tasks, trash, undelete task, deleted task, clean up]
permissions: [tasks.tasks.archive, tasks.tasks.delete, tasks.trash.manage]
mcp_tools: [tasks_tasks_archive, tasks_tasks_restore, tasks_tasks_delete, tasks_tasks_list, tasks_trash_list, tasks_trash_restore, tasks_trash_purge]
related: [bulk-edit-tasks, update-and-assign-a-task, restore-from-the-trash]
---

Archive a task to take it out of lists and boards while keeping its history. You can restore it at any time. Delete it when it should not exist at all: it goes to the Tasks trash first, so you can still bring it back.

## Before you start
- You need permission to archive tasks (it also lets you restore them), or permission to delete tasks.

## Steps
1. Open the task from [All tasks](/tasks/all) or [My tasks](/tasks).
2. Click the **…** menu at the top right of the task.
3. Choose **Archive**, or choose **Delete** and confirm with **Move to trash**.

On a board you can also delete a task from the card's **…** menu.

## Find and restore archived tasks
1. Open [All tasks](/tasks/all), click **Display** and turn on **Archived tasks only**. The list now shows only archived tasks, with an **Archived** chip next to the page title (click its **×** to go back).
2. Click a task to open it. The task shows an **Archived** notice with a **Restore** button. You can also choose **Restore** in the **…** menu at the top right of the task.
3. To restore many tasks at once, select them in the archived list and click **Restore** in the bar at the bottom.

A restored task is back in lists and boards, with its status, comments and history as before, and can be edited again.

## Restore a deleted task
1. Click **Trash** in the Tasks sidebar to open the [Tasks trash](/tasks/trash).
2. Find the task (search by title) and click **Restore**.

The task comes back with its comments, checklist, links, attachments, watchers and labels. If it repeats, the repetition goes on.

## What happens when the trash period ends
After the trash period (30 days unless your organization changed it), the task is deleted permanently. You can also delete it right away with **Delete forever** in the trash.
- Comments, the checklist, links, watchers and file attachments are removed with the task. This can't be undone.
- Uploaded files stay in [Files](/files).
- Sub-tasks are kept and become top-level tasks.
- Time logged on the task keeps its hours, without the task.
- If the task repeats, the repetition stops; copies already made stay.

## Good to know
- Archived tasks are read-only and are hidden from lists and boards until you restore them.
- An archived task that repeats creates no copies while it is archived. Restore it to start again. A task in the trash makes no copies either. See [Repeat a task](/guide/tasks/repeat-a-task).
- Sub-tasks of a task in the trash stay in your lists; they show no parent until you restore it.
- A task that went to the trash with its project comes back when you restore the project. It can't be restored on its own while the project is in the trash.
- **Delete forever**, **Empty trash** and the Tasks trash period (**Trash** tab in [Task setup](/tasks/settings)) need permission to manage the Tasks trash.
- To archive, restore or delete many tasks at once, see [Change many tasks at once](/guide/tasks/bulk-edit-tasks).
- See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash) for how the trash works in every app.
