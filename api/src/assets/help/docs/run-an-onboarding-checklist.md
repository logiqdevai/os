---
title: Create and run a checklist
summary: Build a reusable checklist for onboarding, client work, releases, reviews or any process, start it for a member, a customer, a project or another record, and track each step to done.
order: 100
keywords: [onboarding, offboarding, checklist, new hire, leaver, run, steps, employee onboarding, client onboarding, project kickoff, closeout, release, launch, quality check, compliance, security review, maintenance, training, event, sop, process]
permissions: [docs.checklists.manage, docs.pages.read, crm.companies.read, projects.projects.read]
mcp_tools: [docs_checklists_list, docs_checklists_run_start, docs_checklist_runs_list, docs_checklists_get, docs_checklists_create, docs_checklists_update, docs_checklists_items_set, docs_checklists_archive, docs_checklists_unarchive, docs_checklist_runs_get, docs_checklist_runs_item_complete, docs_checklist_runs_item_reopen, docs_checklist_runs_item_skip, docs_checklist_runs_cancel]
related: [build-a-form, make-a-page-required-reading]
---

Checklists are repeatable lists of steps: onboarding and offboarding, client onboarding, project kickoffs and closeouts,
releases, quality checks, compliance and security reviews, maintenance, training, events or any process of your own.
You build the checklist once, then start a run each time. Every run copies the items, assigns them and tracks progress.
A run is for a member (the new hire, the leaver, the release owner), for a record (the customer you onboard, the project you kick off or release,
a deal, a contact or a contract), or for both.

## Before you start
- You need permission to manage checklists (`docs.checklists.manage`) to create, edit and start checklists.
- The member the run is for must already be in your organization.
- To start a run for a record you also need to be able to see that kind of record: customers (`crm.companies.read`), contacts
  (`crm.contacts.read`), deals (`crm.deals.read`), projects (`projects.projects.read`) or contracts (`contracts.contracts.read`).

## Create the checklist
1. Go to [Checklists](/docs/checklists) and click **New checklist**.
2. Enter a **Name** (for example "Developer onboarding" or "Website launch") and choose the **Kind**: **Employee onboarding**,
   **Employee offboarding**, **Client onboarding**, **Project kickoff**, **Project closeout**, **Release / launch**, **Quality check**,
   **Compliance**, **Security review**, **Maintenance**, **Training**, **Event** or **Other**. For **Other**, type a **Kind name**
   (for example "Office move"). Add a **Description** if you like.
3. Click **Create**. The checklist opens.
4. Click **Add item** for each step. For each item set:
   - the title (every item needs one),
   - **Done by**: **The run's member**, **Their manager**, **Checklist owner** or **A specific member**,
   - **Due after (days)**, counted from the day the run starts,
   - **Required** on or off.
5. Use the arrows to reorder items. Changes save automatically.

## Start a run
1. Open the checklist and click **Start a run**.
2. Choose what the run is for:
   - **Employee onboarding** and **Employee offboarding**: pick the **Member**.
   - Every other kind: under **Record**, choose the type (**Customer**, **Contact**, **Deal**, **Project** or **Contract**) and pick
     the record, pick a **Member**, or both. Client onboarding suggests a customer; project kickoff, closeout, release, quality check
     and maintenance suggest a project.
3. Optionally set a **Due date**, then click **Start**. The run opens with all items.

## Work through a run
- Click the circle next to an item to mark it done. Click again to reopen it.
- People with manage rights can **Skip** an item with a reason, or **Cancel run**.
- The bar at the top shows the progress in percent.
- All runs are listed in the **Runs** tab of [Checklists](/docs/checklists), with a status filter (**Not started**, **In progress**, **Completed**, **Cancelled**).
  The **For** column shows the record or member each run is for. The run page links to the record.
- Who can tick items: people who manage checklists, the run's member, an item's named assignee, and the person who started the run.
  The starter holds the member's items when a run is only for a record.

## Good to know
- **Employee onboarding** and **Employee offboarding** checklists start by themselves when a member joins or leaves (if their department, branch and role match). Other kinds are started by hand or by automation.
- Turn off **Active** on a checklist to stop it being started. **Archive** also hides it from the list; running checklists continue.
  To undo, pick **Archived** in the filter on [Checklists](/docs/checklists), open it and click **Unarchive**, then turn **Active** back on.
- Changing a checklist's items does not change runs that already started.
- Each record (or, for runs without a record, each member) can have one open run of the same checklist at a time.
- Required reading with acknowledgement is tracked for the run's member. A run that is only for a record just has the item to tick.
- If you cannot see a record's type, the run shows only the type (for example "Project"), not the record's name.
