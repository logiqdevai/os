---
title: Ask clients to approve deliverables in the portal
summary: Recipe - mark a project deliverable for customer approval, submit it, and follow the client's decision.
order: 90
keywords: [client approval, sign off deliverable, approve design, customer review, deliverable review, revision]
permissions: [projects.projects.read, projects.projects.update, portal.deliverables.approve]
mcp_tools: [portal_deliverable_approvals_list]
related: [what-clients-see-in-the-portal, portal-roles-and-permissions]
---

Clients can approve deliverables or ask for revisions in the portal under **Approvals**.

## Before you start
- The project must be visible to the customer: set its visibility to **Visible to the customer**.
- The client's portal users need a role that can approve deliverables, such as Customer Owner or Customer Manager.

## Steps
1. Open the project in [Projects](/projects) and go to the **Deliverables** tab.
2. Create or edit the deliverable and turn on **Customer reviews and approves this in the portal**.
3. Open the deliverable's actions menu and click **Submit for review**.
4. The client sees it under **Approvals** in the portal and approves it or requests a revision.
5. Follow the status in [Approvals](/client-portal/approvals). Filter by state, for example waiting for the client or changes requested.

## When the client requests changes
- The deliverable's status changes to **Changes requested** (or **Rejected**), and the project's **Deliverables** tab shows the client's comment under the deliverable, with who decided and when.
- The deliverable owner, the project owner and the project members get a notification with the client's comment.
- Make the changes, then click **Submit for review** again. The client sees the deliverable under **Approvals** again.

## Good to know
- Deliverables marked for customer approval show a **Customer approval** badge in the project.
- In the portal, **Approvals** shows a count of deliverables waiting for the client, and each deliverable shows its last decision and comment.
- The [portal overview](/client-portal) shows how many deliverables are awaiting the client.
