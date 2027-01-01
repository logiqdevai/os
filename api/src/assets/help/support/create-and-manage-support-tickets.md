---
title: Create and manage support tickets
summary: Open a ticket from a conversation or by hand, then track its status, priority, owner, customer and SLA until it is resolved.
order: 50
keywords: [ticket, case, new ticket, issue, bug report, assign ticket, resolve ticket, follow ticket, archive ticket, merge ticket, escalate ticket, delete ticket, restore ticket, trash]
permissions: [support.tickets.read, support.tickets.create, support.tickets.update, support.tickets.assign, support.tickets.archive, support.tickets.delete, support.trash.manage]
mcp_tools: [support_tickets_read, support_tickets_get, support_tickets_create, support_tickets_update, support_tickets_change_status, support_tickets_assign, support_tickets_reply, support_tickets_delete, support_trash_list, support_trash_restore, support_tickets_counts, support_tickets_messages_list, support_tickets_follow, support_tickets_unfollow, support_tickets_relations_add, support_tickets_relations_remove, support_tickets_conversations_link, support_tickets_tasks_link, support_tickets_tasks_unlink, support_tickets_archive, support_tickets_restore]
related: [track-time-on-a-support-ticket, merge-and-escalate-tickets, reply-to-support-conversations, set-up-sla-policies, convert-a-ticket-to-a-task, customize-ticket-statuses-and-categories, restore-from-the-trash]
---

A ticket is a structured support case with a reference (for example `SUP-1042`), a status, a priority, an owner and SLA timers. Use tickets for anything that needs follow-up work. Quick questions can stay as conversations.

## Before you start
- You need permission to view tickets. Creating, editing, assigning, archiving and deleting each need their own permission.

## Create a ticket from a conversation
1. Open the conversation in [Inbox](/support).
2. In the details panel, under **Tickets**, click **Ticket** (the button with a plus).
3. The new ticket is linked to the conversation. Fill in the form and click **Create ticket**.

## Create a ticket by hand
1. Go to [Tickets](/support/tickets) and click **New ticket**, or open [New ticket](/support/tickets/new).
2. Enter a **Subject** and a **Description**.
3. Set the **Type** (Question, Bug, Feature request, Change request, Billing, Account, Incident or Other), **Priority** (Urgent, High, Normal or Low) and **Category**.
4. Pick the **Inbox** (or keep **Default inbox**) and an **Assignee**.
5. Link the **Customer** (a CRM company) and, if it is about a project, the **Project**.
6. Add a **Requester name** and **Requester email** if the person who asked is not a user.
7. Click **Create ticket**. SLA timers start right away.

## Work on a ticket
Open a ticket from [Tickets](/support/tickets). On the right you can change **Status**, **Priority**, **Assignee**, **Category**, **Type**, **Customer** and **Project**. Changes save immediately.

- Reply to the customer, or add an **Internal note**, in the composer under **Conversation**.
- Click **Follow** to get notified about changes. Click **Unfollow** to stop.
- Click **Resolve** when the work is done, or use **Send and resolve** in the composer.
- The **SLA** section shows each target (first response, next response, resolution), when it is due, and whether it was **Met** or **Breached**.
- **History** lists every status change, and **Linked work** shows the tasks linked to the ticket.
- Click **Escalate** to raise the escalation level and hand the ticket to someone. See [Merge and escalate support tickets](/guide/support/merge-and-escalate-tickets).
- Use the **…** menu to **Merge…** a duplicate, **Archive** the ticket, or **Move to trash**.

## Find tickets
On [Tickets](/support/tickets), use the quick tabs **Open**, **Mine**, **Unassigned**, **SLA breached** and **Resolved**, or click **Filter** to narrow the list by **Inbox**, **State**, **Assignee**, **Priority**, **SLA** or **Source**. Applied filters show as chips under the search box: click **×** on a chip to remove it, or **Clear all**. You can search by reference, subject or customer. The **Inbox** filter appears when you have more than one inbox.

## Good to know
- Archived tickets are hidden from lists, and their SLA timers stop. To bring one back, open **Filter** → **Archived** → **Archived** on the tickets list, open the ticket and choose **…** → **Restore** (needs the archive permission). Its SLA timers stay stopped.
- **Move to trash** hides the ticket everywhere. You can restore it from [Support trash](/support/trash) until the trash period ends (30 days by default); then it is deleted permanently with its history, SLA timers and task links. Linked conversations stay in the inbox. Deleting from the trash right away needs permission to manage the Support trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Tickets also come in from the client portal and from automations.
