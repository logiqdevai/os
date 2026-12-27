---
title: Merge and escalate support tickets
summary: Combine duplicate tickets into one, and escalate a ticket to raise its level and hand it to someone who can help.
order: 55
keywords: [merge tickets, duplicate ticket, combine tickets, escalate, escalation, escalation level, hand over, raise priority, urgent attention]
permissions: [support.tickets.merge, support.tickets.escalate]
mcp_tools: [support_tickets_merge, support_tickets_escalate]
related: [create-and-manage-support-tickets, reply-to-support-conversations, set-up-sla-policies]
---

When a customer writes twice about the same problem, merge the duplicate ticket into the one you keep working on. When a ticket needs more attention or someone more senior, escalate it.

## Before you start
- To merge, you need permission to merge tickets, and you must be able to see both tickets.
- To escalate, you need permission to escalate tickets.

## Merge two tickets
1. Go to [Tickets](/support/tickets) and open one of the two tickets.
2. Click the **…** menu and choose **Merge…**.
3. Choose the direction:
   - **Merge this ticket into another**: the open ticket closes and the ticket you pick carries on.
   - **Merge another ticket into this one**: the ticket you pick closes and the open ticket carries on.
4. Search for the other ticket by reference, subject or customer and pick it.
5. Read the summary of what will happen and click **Merge tickets**.
6. The surviving ticket opens.

### What a merge does
- The merged ticket moves to your **Closed** status, so its SLA timers stop. It is marked as a duplicate of the surviving ticket and no longer shows in ticket lists.
- Its conversations (customer messages and internal notes) show in the surviving ticket's **Conversation**, and its followers follow the surviving ticket too.
- Linked tasks and field values stay on the merged ticket.
- The surviving ticket lists it under **Merged into this ticket**, and the merged ticket shows a **Merged into** banner with a link. You can no longer reply on the merged ticket.
- A merge cannot be undone. You cannot merge into a ticket that was itself merged.

## Escalate a ticket
1. Open the ticket from [Tickets](/support/tickets).
2. Click **Escalate**.
3. Optionally pick a member in **Escalate to**. They become the assignee and a follower of the ticket.
4. Optionally write a **Reason**. It is posted as an internal note ("Escalated: …") that mentions the member you picked. The customer does not see it.
5. Click **Escalate**.

Each escalation raises the escalation level by one. The ticket header shows **Escalated · L1**, **L2** and so on, and the **Escalation** row on the right shows the level, who it was escalated to and when.

## Good to know
- Escalating does not change the status, priority or SLA targets. Change those on the right if needed.
- A merged ticket cannot be escalated. Escalate the ticket it was merged into.
- AI assistants and MCP clients can do the same with the MCP tools `support_tickets_merge` and `support_tickets_escalate`.
