---
title: Complete and close out a project
summary: Check the completion requirements, write the closeout record, plan handovers and close the project.
order: 90
keywords: [finish project, close project, closeout, project done, handover, lessons learned, reopen]
permissions: [projects.projects.complete, projects.projects.update, projects.projects.reopen, projects.deliverables.accept_on_behalf]
mcp_tools: [projects_closeout_read, projects_closeout_close, projects_projects_complete, projects_handovers_create, projects_closeout_update, projects_handovers_list, projects_handovers_update, projects_handovers_accept, projects_handovers_delete, projects_projects_reopen]
related: [set-up-gates-checklists-and-reviews, track-project-deliverables, archive-or-delete-a-project, restore-from-the-trash]
---

When the work is delivered, close the project so it moves to **Completed**. The **Closeout** tab collects everything you
need: what still blocks completion, a final summary and lessons learned, and handovers to support or maintenance.

## Before you start
- Closing or completing a project needs permission to complete projects.
- Every gate marked **Blocks project completion** must be passed or waived, and every required checklist item done.

## Close out a project
1. Go to [All projects](/projects), open the project and open the **Closeout** tab.
2. Check **Completion requirements**. Required items that are still open block completion; the others are recommended.
   If something blocks, a "Cannot complete yet" notice lists the gates and checklist items. Click a gate, a checklist
   item or a count to jump to it on the **Gates & reviews** tab, and use **Open …** next to any open requirement to go
   where it is fixed (deliverables, tasks, RAID, reviews or handovers).
3. Fill in the **Closeout record**: **Final status summary**, **Customer outcome**, **Outstanding items** and
   **Lessons learned**. It saves as you type.
4. Turn on **Customer acceptance recorded** if the customer accepted the delivery.
5. Under **Handovers**, click **Plan handover** to hand the work to support, maintenance or another team. Choose the
   **Type**, **Scheduled for** date and **New owner**, and add a checklist, open items and notes. The new owner clicks
   **Accept** when they take it over.
6. Click **Close project** and confirm. The record is saved and the project moves to **Completed** in one step: if
   either fails, nothing changes.

## Complete without the closeout record
Click **Complete** in the project header and confirm with **Complete project**. The same requirements apply. If tasks
are still open, the dialog tells you how many.

## Reopen a completed project
Open the **…** menu in the project header and choose **Reopen**. This needs permission to reopen projects.

## Good to know
- Recording customer acceptance needs permission to accept deliverables on the customer's behalf.
- Completed and cancelled projects leave the default **Active** view of [All projects](/projects). Choose **Completed**
  or **All stages** in the stage filter to see them. To put one away for good, [archive it](/guide/projects/archive-or-delete-a-project).
- Deleting a handover moves it to the [Projects trash](/projects/trash), where you can restore it until the trash period
  ends. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
