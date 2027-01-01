---
title: Manage a support incident
summary: Declare an incident when many customers report the same problem, link their tickets and post status updates, including updates customers can see.
order: 100
keywords: [incident, outage, status page, many tickets, same problem, status update, downtime]
permissions: [support.tickets.read, support.tickets.update, support.incidents.publish]
mcp_tools: [support_incidents_list, support_incidents_get, support_incidents_delete, support_incidents_create, support_incidents_update, support_incidents_tickets_attach, support_incidents_tickets_detach, support_incidents_updates_post]
related: [create-and-manage-support-tickets, reply-to-support-conversations, restore-from-the-trash]
---

An incident groups the tickets about one problem, such as an outage, and keeps a timeline of updates. Updates marked for customers also appear in the client portal.

## Before you start
- Anyone who can view tickets can see incidents. Declaring and updating incidents needs permission to update tickets.
- Posting updates customers can see needs permission to publish incident updates.

## Declare an incident
1. Go to [Incidents](/support/incidents) and click **Declare incident**.
2. Enter a **Title** and **What is happening**.
3. Pick the **Severity**: **Minor**, **Major** or **Critical**.
4. List the **Affected services**, separated by commas.
5. Click **Declare**.

## Link affected tickets
1. Open the incident.
2. In the **Affected tickets** section, click **Add**.
3. Search by reference, subject or customer and pick the tickets.

## Post an update
1. On the incident page, write in **Post an update**.
2. Choose the update status: **Investigating**, **Identified**, **Monitoring** or **Resolved**.
3. Turn on **Show to customers** to publish it to customers. Leave it off for an internal update.
4. Click **Post**.

The **Timeline** shows every update, marked **Shown to customers** or **Internal**.

## Good to know
- Use **Change status** to move the incident between **Detected**, **Confirmed**, **Resolved** and **Dismissed**.
- Some incidents are flagged **Detected by AI** when the assistant spots many similar tickets.
- **Delete incident** moves the incident to the [Support trash](/support/trash). It and its timeline are hidden, including updates customers saw, but its tickets stay linked, so restoring it brings everything back. When it is deleted for good, the tickets stay and are only unlinked. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
