---
title: Post a project status update
summary: Share progress and set the project's health with a written or AI-drafted status update.
order: 50
keywords: [status report, weekly update, health, RAG, on track, at risk, off track, AI summary, progress report]
permissions: [projects.status_updates.publish]
mcp_tools: [projects_status_updates_draft, projects_status_updates_publish, projects_status_updates_list, projects_status_updates_get, projects_status_updates_update, projects_status_update_drafts_publish, projects_status_updates_delete]
related: [manage-project-raid, plan-project-milestones]
---

Status updates tell the team (and, if you choose, the customer) what was done, what comes next and how healthy the
project is. Publishing an update sets the project's health shown everywhere in Projects.

## Before you start
- You need permission to publish status updates.
- The **AI draft** button uses your organization's own AI connection. Without one you can still start from the facts.

## Write an update
1. Go to [All projects](/projects), open the project and open the **Updates** tab.
2. Click **Write update**.
3. Write the **Summary**, choose the **Health** and set **Progress %**.
4. Fill in what applies: **Done since last update**, **In progress**, **Next**, **Needed from the customer**, **Risks**,
   **Blockers** and **Decisions**.
5. Turn on **Share with the customer** if the customer should see it in the client portal.
6. Leave **Publish now** on and click **Publish update**, or turn it off and click **Save draft**.

## Let AI draft it
1. On the **Updates** tab, click **AI draft**.
2. A draft is built from recent completed tasks, milestones, open risks, blockers and decisions. It opens for review.
3. Read and edit every line, then publish it. Drafts show **Review** and **Publish** buttons in the list.

If no AI provider is connected, a notice appears. Click **Start from the facts** to open an update prefilled with the
same facts (no AI), or **Dismiss**.

## Good to know
- Health values are **On track**, **At risk**, **Blocked**, **Off track** and **No update**.
- When an update is published, every active project member except you gets a notification with a link to the
  **Updates** tab.
- Drafts are visible only to people who can publish status updates.
- **Share with the customer** is only available when the project's visibility is **Visible to the customer**.
- The latest update also appears on the project's **Overview** tab. Projects that are at risk, blocked or off track are
  listed under **Needs attention** in the portfolio [Overview](/projects/overview).
