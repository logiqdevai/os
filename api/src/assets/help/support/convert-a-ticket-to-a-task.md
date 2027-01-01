---
title: Convert a ticket to a task
summary: Turn a support ticket into a task for your delivery team, linked both ways so support can follow the work.
order: 60
keywords: [ticket to task, escalate to development, bug to task, hand off, linked work, create task from ticket]
permissions: [support.tickets.convert_to_task, tasks.tasks.create]
mcp_tools: [support_tickets_convert_to_task, support_tickets_tasks_link, support_tickets_tasks_unlink]
related: [create-and-manage-support-tickets, create-a-task, update-and-assign-a-task]
---

When a ticket needs real work, such as a bug fix or a change, convert it to a task. The task lands in the Tasks app, and the ticket keeps a link to it so support can see its progress.

## Before you start
- You need permission to convert tickets to tasks, and permission to create tasks.

## Steps
1. Go to [Tickets](/support/tickets) and open the ticket.
2. Click **Convert to task**.
3. Check the **Title**. It starts as the ticket subject.
4. Pick a **Project** and an **Assignee** if you know them.
5. Turn on **Visible to the client** if the task should show in the client portal project view.
6. Click **Create task**.

## What happens next
- The task description gets the ticket description plus "From support ticket" and the ticket reference.
- The task priority follows the ticket priority.
- If you don't pick a project, the ticket's project is used, or the category's default project.
- The ticket shows the task under **Linked work**, with its ID and status. Click the ID to open it in [Tasks](/tasks).
- A note "Converted to task" is added to the ticket's conversation.

## Good to know
- A ticket can be converted only once. After that the button shows **Converted**.
- Converting does not close the ticket. Resolve it yourself when the customer is helped.
