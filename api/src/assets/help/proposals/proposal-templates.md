---
title: Set up proposal templates and approval rules
summary: Create templates per type of work so new proposals start with the right sections and terms, and rules for who approves.
order: 70
keywords: [template, proposal template, boilerplate, standard sections, approval rule, default terms, delete template, trash]
permissions: [proposals.templates.manage, proposals.approval_rules.manage, proposals.trash.manage]
mcp_tools: [proposals_proposals_create, proposals_trash_list, proposals_trash_restore, proposals_templates_list, proposals_templates_get, proposals_templates_create, proposals_templates_update, proposals_templates_duplicate, proposals_templates_archive, proposals_templates_unarchive, proposals_templates_delete]
related: [create-a-proposal, proposal-approval, restore-from-the-trash]
---

Templates give new proposals their sections, payment terms and validity. Approval rules decide who approves a version
before it is sent.

Every organization starts with a **Professional services proposal** template: cover, executive summary, about us, scope of work, deliverables, timeline, investment, payment schedule, assumptions, exclusions, terms and next steps, with a 40/40/20 payment plan and keywords for the customer and contact. It is the default template unless you already had one. Edit it, duplicate it per type of work, or archive it.

## Before you start
- You need permission to manage proposal templates, and to manage approval rules for rules.

## Create a template
1. Go to [Templates & rules](/proposals/templates) and click **New template**.
2. Enter the **Name**, **Work type** (for example website, mobile app, retainer) and **Language**.
3. Set **Valid for (days)**, a **Description** and the **Default payment terms**.
4. Turn on **Default for new proposals** if this should be preselected.
5. Edit the **Sections**. You start with Cover, Executive summary, Scope of work, Timeline, Investment and Terms & conditions. Click **Insert keyword** to add a value that is filled in when the proposal is sent, such as **Contact name** or **Valid until**.
6. Click **Create template**.

## Add an approval rule
1. On [Templates & rules](/proposals/templates), under **Approval rules**, click **New rule**.
2. Enter the **Name** (for example "Discount over 10%") and **Priority**.
3. Add **Conditions**. All of them must match.
4. Add **Approval steps** with an approver each. Steps with the same number run in parallel; higher numbers wait for lower ones.
5. Leave **Enabled** on and click **Create rule**.

## Good to know
- Saving changed template content creates a new template version. Existing proposals never change.
- Use **Duplicate** to start a new template from an existing one, and **Archive** to stop offering it. To bring an archived template back, switch the list filter from **Active** to **Archived** and click **Restore** in its row menu.
- **Move to trash** deletes a template. It stays in the [Proposals trash](/proposals/trash) for the trash period (30 days by default) and can be restored from there by anyone who manages templates; then it is deleted permanently. A trashed template is no longer the default. Proposals made from it keep their content. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Without approval rules, proposals can be sent without approval.
