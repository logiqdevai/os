---
title: Use workflow blocks
summary: What each workflow block does — branches, loops, merges, waits, approvals, sub-workflows, AI, people and app actions — and how to pass data between them with variables and filters.
order: 15
keywords: [blocks, nodes, if else, switch, branch, loop, for each, iterate, merge, filter, aggregate, set values, wait for event, sub workflow, run workflow, ai agent, variables, templates, filters, mcp tools as blocks, n8n, make]
permissions: [automation.rules.update, automation.rules.run]
mcp_tools: [automation_catalog_read, automation_blocks_tool_get, automation_rules_update, automation_rules_test_node]
related: [create-a-workflow, test-a-workflow, approve-workflow-steps, run-a-workflow-from-a-record]
---

A workflow is a set of blocks connected from their output ports. Each block does one thing and hands its output to the next. This page lists the built-in blocks and explains variables.

## Before you start
- You need permission to update workflows. **Run workflow** blocks need permission to run workflows.

## Logic
| Block | What it does | Ports |
| -- | -- | -- |
| **If / Else** | Checks conditions on any value (trigger, earlier blocks, loop item). | **Yes**, **No** |
| **Switch** | Compares one value with several cases. Add a case per value. | one per case, **Otherwise** |
| **For each** | Runs the blocks on the **Each item** path once per item of a list (up to 1000), then continues on **Done** with the results of every item. Inside the loop, `{{item}}` is the current item and `{{index}}` its number from 0. | **Each item**, **Done** |
| **Merge** | Waits until every path leading to it has finished, then continues with the outputs of the paths that ran. | Next |
| **Filter** | Keeps the items of a list that match conditions (use `item.` fields). | Next |
| **Aggregate** | Counts, sums or collects a field over a list. | Next |
| **Set values** | Builds named values from variables and filters, for example a formatted title. | Next |
| **Stop** | Ends the run here, as succeeded or failed. | — |

## Flow control and people
| Block | What it does | Ports |
| -- | -- | -- |
| **Wait** | Pauses for a duration, or until a date. | Next |
| **Wait for event** | Pauses until an event happens, for example "proposal accepted" for this record, with optional conditions and a time-out. | Next, **Timed out** |
| **Require approval** | Asks a person or approval policy to decide. See [Approve workflow steps](/guide/automation/approve-workflow-steps). | **Approved**, **Rejected** |
| **Run workflow** | Starts another published workflow with a payload. With **Wait for it** on, continues when the other workflow finishes, with its output. | Next |
| **Create task and wait** | Creates a task for people and pauses until it is completed. | Next, **Timed out** |

## AI
- **AI step** — summarize, classify (with a confidence threshold), extract fields, or draft text. A classification below the threshold leaves on the **Unsure** port so a person can check it.
- **AI agent** — give the AI a goal and pick the app actions it may use; it decides which to call (up to 20 calls). It runs with the workflow's permissions, and sensitive actions also need destructive blocks allowed.

Both use your organization's AI key and spend limit.

## App actions
- The library's **Blocks** tab has friendly versions of common actions: create, update and assign tasks, create a lead or ticket, update a company, deal or project, create a Docs page, send a notification, email or SMS, post to a channel and call a webhook.
- **All app actions** has every action of the app — the same actions AI agents use through MCP — grouped by module. Their inputs come from the action itself; record fields such as a company or project get a picker.
- Actions that only read (lists, look-ups) are handy before a **For each** or **If / Else**: for example list overdue invoices, then loop over them.

## Variables and filters
- Click the variable button next to an input to insert a value. You can use:
  - the trigger: `{{event.entity_id}}`, `{{event.payload.amount}}`
  - earlier blocks: `{{steps.<block id>.output.<field>}}`
  - inside a loop: `{{item.title}}`, `{{index}}`
  - the current time: `{{now}}`
- Add filters with `|`, for example `{{event.payload.name | upper}}`, `{{now | add_days:3 | date}}`, `{{steps.list.output.data | pluck:title | join:, }}`, `{{steps.list.output.data | length}}`. Filters include upper, lower, trim, default, number, round, add, multiply, length, first, last, pluck, join, sum, split, slice, date, datetime, add_days, add_hours, days_until, replace, truncate and json.
- A block's id (shown in its panel) is what later blocks use in `steps.<id>`. Renaming the id updates the blocks that refer to it.
- Pin a block's test output (see [Test a workflow](/guide/automation/test-a-workflow)) so the variable picker lists its real fields.

## Errors
Each block has **If this block fails**:
- **Stop the run** — retry, then dead-letter the run.
- **Continue on the normal path** — carry on as if it succeeded, with the error as output.
- **Follow the "On error" path** — adds an **On error** port so you can handle the failure, for example notify someone.

**Skip this block (disabled)** keeps the block on the canvas but passes straight through it.

## Good to know
- A run can execute at most 2000 blocks (loops included), and loops at most 1000 items.
- A run uses the version that was published when it started.
