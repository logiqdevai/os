---
title: Track deliverables and customer approval
summary: List what the customer receives, submit each deliverable for review and record acceptance.
order: 70
keywords: [deliverable, sign-off, acceptance, approval, customer approval, handover item]
permissions: [projects.deliverables.manage, projects.deliverables.accept_on_behalf]
mcp_tools: [projects_deliverables_list, projects_deliverables_get, projects_deliverables_create, projects_deliverables_update, projects_deliverables_submit, projects_deliverables_review, projects_deliverables_delete]
related: [plan-project-milestones, handle-project-change-requests, complete-and-close-a-project, restore-from-the-trash]
---

Deliverables are the things the customer receives, such as designs, builds or documents. Each one moves through review
until the customer accepts it, either in the client portal or recorded by your team.

## Before you start
- You need permission to manage deliverables.
- Recording acceptance on the customer's behalf needs its own permission.

## Add a deliverable
1. Go to [All projects](/projects), open the project and open the **Deliverables** tab.
2. Click **Add deliverable**.
3. Enter the **Name**, and optionally a **Milestone**, **Due** date, **Status**, **Owner** and **Description**. Picking a
   milestone fills in its owner as the deliverable's owner; you can change it.
4. Turn on **Customer reviews and approves this in the portal** if the customer should approve it themselves.
5. Click **Add deliverable**.

## Review a deliverable
1. When the work is ready, open the row's **…** menu and choose **Submit for review**.
2. Once it is **Submitted**, the same menu offers:
   - **Record acceptance** — use this when the customer accepted outside the portal. Your name is kept as the recorder.
   - **Changes requested** or **Rejected** — add a comment; the owner is notified.

## Good to know
- Deliverables marked for customer approval show a **Customer approval** badge and are approved in the client portal.
- Files are attached in [Files](/files); the deliverable tracks status and approval only.
- The team can set **Planned**, **In progress**, **Ready for review** or **Cancelled** directly. **Accepted**,
  **Changes requested** and **Rejected** come only from a review decision.
- Deleting a deliverable moves it to the [Projects trash](/projects/trash) with its review history. You can restore it
  until the trash period ends; after that both are deleted permanently. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
