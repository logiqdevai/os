---
title: Set up proposal templates and approval rules
summary: Create templates per type of work so new proposals start with the right sections and terms, and rules for who approves.
order: 70
keywords: [template, proposal template, boilerplate, standard sections, approval rule, default terms]
permissions: [proposals.templates.manage, proposals.approval_rules.manage]
mcp_tools: [proposals_proposals_create]
related: [create-a-proposal, proposal-approval]
---

Templates give new proposals their sections, payment terms and validity. Approval rules decide who approves a version
before it is sent.

## Before you start
- You need permission to manage proposal templates, and to manage approval rules for rules.

## Create a template
1. Go to [Templates & rules](/proposals/templates) and click **New template**.
2. Enter the **Name**, **Work type** (for example website, mobile app, retainer) and **Language**.
3. Set **Valid for (days)**, a **Description** and the **Default payment terms**.
4. Turn on **Default for new proposals** if this should be preselected.
5. Edit the **Sections**. You start with Cover, Executive summary, Scope of work, Timeline, Investment and Terms & conditions. Use `{{variables}}` in the text.
6. Click **Create template**.

## Add an approval rule
1. On [Templates & rules](/proposals/templates), under **Approval rules**, click **New rule**.
2. Enter the **Name** (for example "Discount over 10%") and **Priority**.
3. Add **Conditions**. All of them must match.
4. Add **Approval steps** with an approver each. Steps with the same number run in parallel; higher numbers wait for lower ones.
5. Leave **Enabled** on and click **Create rule**.

## Good to know
- Saving changed template content creates a new template version. Existing proposals never change.
- Use **Duplicate** to start a new template from an existing one, and **Archive** to stop offering it.
- Without approval rules, proposals can be sent without approval.
