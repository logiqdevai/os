---
title: Handle a change request on a project
summary: Record a change to scope, timeline or cost, and approve or reject it.
order: 75
keywords: [change request, CR, scope change, scope creep, variation, extra work]
permissions: [projects.change_requests.manage, projects.change_requests.approve]
mcp_tools: [projects_change_requests_list, projects_change_requests_get, projects_change_requests_create, projects_change_requests_update, projects_change_requests_decide, projects_change_requests_delete]
related: [track-project-deliverables, post-a-project-status-update, restore-from-the-trash]
---

A change request records a change to what the project delivers, when, or at what cost. Each request gets a number per
project (CR-1, CR-2 …) so everyone can refer to it.

## Before you start
- Creating change requests needs permission to manage them. Approving or rejecting needs permission to approve them.

## Steps
1. Go to [All projects](/projects), open the project and open the **Updates** tab.
2. Under **Change requests**, click **New change request**.
3. Describe the **Change**, choose a **Priority**, enter the **Timeline impact (days)** and add **Details**.
4. Turn on **Visible to the customer** if the customer should see it.
5. Click **Create**.
6. A person allowed to approve clicks the tick (approve) or the cross (reject) on the request's row.

## Good to know
- The **Impact** column shows the extra days, for example "+5 days".
- Approving a change request here doesn't change the price. Commercial approval stays with proposals and contracts.
- A deleted change request goes to the [Projects trash](/projects/trash) and keeps its number, so CR numbers are never
  reused. Approved, scheduled and implemented requests are part of the project record and can't be deleted; cancel them
  instead. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
