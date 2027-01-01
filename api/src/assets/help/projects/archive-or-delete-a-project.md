---
title: Archive or delete a project
summary: Hide a finished project by archiving it, or move it to the trash and choose what happens to its tasks. Trashed projects can be restored until the trash period ends.
order: 100
keywords: [archive project, unarchive project, archived projects, delete project, remove project, restore project, project trash, undelete project, project tasks after delete]
permissions: [projects.projects.archive, projects.projects.delete, tasks.tasks.delete, projects.trash.manage]
mcp_tools: [projects_projects_delete, projects_trash_list, projects_trash_restore, projects_trash_purge, projects_projects_archive, projects_projects_unarchive, projects_projects_reopen]
related: [complete-and-close-a-project, create-a-project-template, restore-from-the-trash]
---

Archive a project when you want it out of the way but keep its history. Delete it when it should not exist at all: it goes to the Projects trash first, so you can still bring it back.

## Archive a project
1. Go to [All projects](/projects) and open the project.
2. Open the **…** menu in the project header and choose **Archive**.
3. Confirm with **Archive**.

Archived projects are hidden from lists and pickers. Tasks and history are kept, and the project becomes read-only.
To find archived projects, choose **Archived** in the stage filter on [All projects](/projects). To bring one back, open it, then open the same menu and choose **Restore**.

## Delete a project
1. Open the project, open the **…** menu and choose **Delete**.
2. If the project has tasks, choose what happens to them:
   - **Move its tasks to the trash too** — the tasks go to the trash with the project and come back if you restore it.
   - **Keep tasks** — they stay without a project, milestone or workstream, also if you restore the project later.
3. Confirm with **Move to trash** (or **Move project and N tasks to trash**).

The project leaves every list right away and moves to the [Projects trash](/projects/trash).

## Restore a project
1. Click **Trash** in the Projects sidebar to open the [Projects trash](/projects/trash).
2. Find the project and click **Restore**.

The project comes back with its milestones, deliverables, RAID items, updates, governance records, members and tags, and with the tasks that went to the trash with it.

## What happens when the trash period ends
After the trash period (30 days unless your organization changed it), the project is deleted permanently. You can also delete it right away with **Delete forever** in the trash.
- Milestones, deliverables, RAID items, updates and governance records are deleted with the project.
- Tasks that went to the trash with the project are deleted with it, with their comments, checklists, attachments and links.
- Time entries and invoices are kept without a project.
- This can't be undone.

## Good to know
- Archiving needs permission to archive projects. Deleting and restoring needs permission to delete projects.
- **Move its tasks to the trash too** also needs permission to delete tasks. Without it, only **Keep tasks** is available.
- A task that went to the trash with its project can't be restored on its own while the project is in the trash. Restore the project instead.
- Milestones, workstreams, deliverables, RAID items, status updates, change requests, gates, checklists, reviews and
  handovers deleted inside a project also go to the Projects trash, each on its own tab. Restoring one needs the same
  permission as deleting it, and works only while its project is not in the trash.
- **Delete forever**, **Empty trash** and the Projects trash period (**Trash** tab in [Project setup](/projects/settings)) need permission to manage the Projects trash.
- See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash) for how the trash works in every app.
