---
title: Use gates, checklists and reviews
summary: Add approval and quality gates, phase checklists and review records that keep a project on track.
order: 80
keywords: [gate, quality gate, approval gate, sign-off, checklist, retrospective, kickoff, review, governance]
permissions: [projects.projects.update, projects.gates.decide]
mcp_tools: [projects_gates_list, projects_gates_create, projects_gates_decide, projects_checklists_list, projects_checklist_items_update, projects_reviews_list, projects_reviews_create, projects_gates_update, projects_gates_reopen, projects_gates_delete, projects_reviews_update, projects_reviews_delete, projects_review_actions_create_task, projects_checklists_create, projects_checklists_update, projects_checklists_delete, projects_checklist_items_create, projects_checklist_items_delete, projects_checklist_items_create_task]
related: [complete-and-close-a-project, manage-project-raid, restore-from-the-trash]
---

The **Gates & reviews** tab of a project holds three things: gates that must be passed, checklists for each phase, and a
record of reviews and retrospectives.

## Before you start
- Adding and editing gates, checklists and reviews needs permission to edit the project.
- Passing, failing or waiving a gate needs permission to decide gates.
- Archived projects are read-only.

## Add and decide a gate
1. Go to [All projects](/projects), open the project and open the **Gates & reviews** tab.
2. Under **Gates**, click **Add gate**.
3. Enter the **Name**, choose the **Kind** (**Approval gate** or **Quality gate**), an optional **Milestone** and the
   **Approver**, and describe **What must be true**. Picking a milestone fills in its owner as the approver; you can
   change it.
4. Turn on **Blocks project completion** if the project can't be completed until this gate is passed or waived.
5. Click **Add gate**.
6. When it's time, the approver clicks **Decide**, chooses **Pass**, **Fail** or **Waive**, adds a comment and confirms.
   The decision is recorded in the audit log.

## Add a checklist
1. Under **Checklists**, click **New checklist**.
2. Enter the **Name** and choose the **Phase** (for example **Kickoff**, **QA** or **Launch**).
3. Under **Items**, type an item, turn on **Required** if the project can't be completed until it is done, and click
   **Add** (or press **Enter**). Repeat for each item.
4. To change an item, click its pencil, edit the text and press **Enter**. Switch **Required** on or off per item, or
   click the bin to remove it.
5. Click **Create checklist**. Tick items off as they are done.

## Record a review
1. Under **Reviews & retrospectives**, click **Record review**.
2. Choose the type, such as **Kickoff**, **Milestone review**, **Retrospective** or **Post-project review**.
3. Enter the **Title**, **Held on** date and **Facilitator**, add notes, and add follow-up actions with **Add action**.
4. Click **Record review**.

## Good to know
- Templates can include checklists, so every new project starts with them. See
  [Create a project template](/guide/projects/create-a-project-template).
- Open blocking gates and required items are listed on the **Closeout** tab under **Completion requirements**.
- Deleting a gate, checklist or review moves it to the [Projects trash](/projects/trash). A gate or checklist in the
  trash no longer blocks completion. You can restore it until the trash period ends. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
