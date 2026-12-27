---
title: Run an onboarding or offboarding checklist
summary: Build a reusable checklist of steps, start it for a new or leaving member, and track each step to done.
order: 100
keywords: [onboarding, offboarding, checklist, new hire, leaver, run, steps, employee onboarding]
permissions: [docs.checklists.manage, docs.pages.read]
mcp_tools: [docs_checklists_list, docs_checklists_run_start]
related: [build-a-form, make-a-page-required-reading]
---

Checklists are repeatable lists of steps for onboarding and offboarding. You build the checklist once, then start a
run for each person. Every run copies the items, assigns them and tracks progress.

## Before you start
- You need permission to manage checklists (`docs.checklists.manage`) to create, edit and start checklists.
- The member the run is for must already be in your organization.

## Create the checklist
1. Go to [Checklists](/docs/checklists) and click **New checklist**.
2. Enter a **Name** (for example "Developer onboarding"), choose the **Kind** (**Onboarding** or **Offboarding**) and add a **Description**.
3. Click **Create**. The checklist opens.
4. Click **Add item** for each step. For each item set:
   - the title (every item needs one),
   - **Done by**: **The new / leaving member**, **Their manager**, **Checklist owner** or **A specific member**,
   - **Due after (days)**, counted from the day the run starts,
   - **Required** on or off.
5. Use the arrows to reorder items. Changes save automatically.

## Start a run
1. Open the checklist and click **Start for a member**.
2. Pick the **Member** and, optionally, a **Due date**.
3. Click **Start**. The run opens with all items.

## Work through a run
- Click the circle next to an item to mark it done. Click again to reopen it.
- People with manage rights can **Skip** an item with a reason, or **Cancel run**.
- The bar at the top shows the progress in percent.
- All runs are listed in the **Runs** tab of [Checklists](/docs/checklists), with a status filter (**Not started**, **In progress**, **Completed**, **Cancelled**).

## Good to know
- Turn off **Active** on a checklist to stop it being started. **Archive** does the same permanently; running checklists continue.
- Changing a checklist's items does not change runs that already started.
