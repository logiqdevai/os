---
title: Choose a trigger and conditions
summary: Start a workflow when something happens, on a schedule, a set number of days before or after a date, from a webhook or by hand, and filter with conditions.
order: 20
keywords: [trigger, event trigger, schedule, cron, recurring, date trigger, before due date, webhook trigger, manual run, conditions, filter]
permissions: [automation.rules.create, automation.rules.update]
mcp_tools: [automation_catalog_read, automation_rules_update, automation_rules_date_preview, automation_scope_options_list]
related: [create-a-workflow, send-and-receive-webhooks, test-a-workflow, run-a-workflow-from-a-record, use-workflow-blocks]
---

The trigger decides when a workflow starts. Its conditions decide whether it continues. For branches later in the flow, use an **If / Else** or **Switch** block (see [Use workflow blocks](/guide/automation/use-workflow-blocks)).

## Before you start
- You need permission to create or update workflows.

## Pick a trigger
In the workflow builder, select the **Trigger** block (the first block on the canvas). Under **Starts when**, choose one:

| Trigger | When it runs |
| -- | -- |
| **When something happens** | When an event happens in a module, for example a deal is won or a ticket is created. Pick the event under **Choose an event**. Events you can't access are marked **no access**. |
| **On a schedule** | On a **Repeat** schedule such as **Every hour**, **Every day at 09:00**, **Weekdays at 09:00**, **Every Monday at 09:00**, **First day of the month at 09:00**, or a **Custom cron expression**. Set the **Timezone**. |
| **Days before or after a date** | A number of days before or after a date on a record, for example 7 days before a contract ends. Pick the **Date to watch**, the **Days** and **When**. |
| **Inbound webhook** | When another system calls one of your inbound endpoints. Pick it under **Inbound endpoint**. See [Send and receive webhooks](/guide/automation/send-and-receive-webhooks). |
| **Run manually** | When someone with permission clicks **Run now**, or through the API or MCP. Set **Run workflow button on** to a record type (deals, companies, contacts, leads, support tickets, projects, tasks) to also show a **Run workflow** button on those records. See [Run a workflow from a record](/guide/automation/run-a-workflow-from-a-record). |

## Add conditions
1. On the **Trigger** block, under **Only continue when**, click **Add condition**.
2. Enter or pick a **Field**, for example `event.payload.amount`.
3. Pick an operator, such as **equals**, **is greater than**, **contains**, **is one of (comma separated)**, **is set** or **changed**.
4. Enter the **Value**.
5. Choose whether **all** or **any** of the conditions must match.

Without conditions, the workflow always continues.

## Good to know
- When conditions don't match, the run is recorded as **Skipped**. Its details show each condition and the actual value.
- Support has its own list of support workflows at [Automation](/support/automation) in the Support app. Create them with a Support trigger such as ticket created or SLA at risk.
