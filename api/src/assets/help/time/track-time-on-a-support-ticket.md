---
title: Track time on a support ticket
summary: Start a timer or log time from a ticket, and see the total time spent on it.
order: 25
keywords: [ticket time, support time, time spent, billable support, bill support hours, timer on ticket, log hours on ticket]
permissions: [time.entries.create_own, time.entries.read_own, support.tickets.read]
mcp_tools: [time_timers_start, time_timers_stop, time_entries_create, time_entries_list, support_tickets_get, time_reports_read]
related: [start-a-timer, log-time-manually, create-and-manage-support-tickets, time-reports-and-export, bill-tracked-time-to-a-client]
---

Track the time you spend on a support case on the ticket itself. The time lands in your timesheet like any other entry, and the ticket shows the total.

## Before you start
You need permission to log your own time and to see the ticket.

## Steps
1. Open the ticket from [Tickets](/support/tickets).
2. In **Time spent** on the right, click **Start timer**. If a timer is already running on something else, click **Switch to this ticket**. That stops the old timer and saves its time.
3. Use the pause button while you are away, and click **Stop** when you are done. The time becomes an entry linked to the ticket.
4. To add time afterwards, click **Log time** in **Time spent**. The ticket and its project are filled in for you.

You can also pick a ticket when you log time anywhere else: in **Log time** on [Time entries](/time/entries), choose it under **Support ticket**.

## Good to know
- **Time spent** shows the total logged by everyone and how much of it is billable. Below it you see your own latest entries.
- Ticket time is billable by default when your organization bills time by default, even without a project. Internal time with no project and no ticket is not billable.
- If the ticket belongs to a project, the time is logged on that project. A ticket from another project cannot be used.
- When a project requires a task, a support ticket counts as one.
- Merged tickets cannot get new time. Log it on the ticket they were merged into.
- In [Reports](/time/reports), group **By ticket** to see hours per ticket. **By customer** also counts ticket time without a project for the ticket's customer.
