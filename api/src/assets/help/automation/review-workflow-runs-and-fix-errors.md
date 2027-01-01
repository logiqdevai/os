---
title: Review workflow runs and fix errors
summary: Follow every run of your workflows, see why one failed or was skipped, and retry or cancel it.
order: 50
keywords: [runs, execution history, failed run, error, retry, dead letter, skipped, cancel run, event log, debug automation]
permissions: [automation.runs.read, automation.runs.manage]
mcp_tools: [automation_runs_list, automation_runs_get, automation_runs_retry, automation_events_list, automation_runs_cancel, automation_dead_letter_list, automation_events_get, automation_events_reprocess]
related: [test-a-workflow, publish-and-turn-on-a-workflow, configure-automation-settings]
---

Every time a workflow starts, a run is recorded with its trigger, steps, result and duration. Failed runs are retried automatically; a run that still fails after all retries is dead-lettered.

## Before you start
- You need permission to view runs. Retrying and cancelling runs needs permission to manage runs.

## Find runs
1. Go to [Runs](/automation/runs), or open a workflow and its **Runs** tab.
2. Filter by status (for example **Failed**, **Dead-lettered**, **Skipped**, **Awaiting approval**) and by mode (**Live**, **Test**, **Dry run**). Search by workflow, trigger or error.
3. Click a run to open it.

[Overview](/automation) also shows **Recent runs** and **Needs attention**: the workflows with the most failures.

## Read a run
The run page shows:
- **Conditions** — whether they matched. If not, the run was skipped, and each condition shows the actual value.
- **Path** — the workflow on a canvas: connections that fired are green, each block is outlined with its result, and **×n** shows how often a block ran inside a loop.
- **Steps** — each block that ran with its **Input**, **Output** and error. Blocks inside a loop show the item number, and blocks that branched show the path they took. A block waiting for an event shows what it waits for and until when.
- **Trigger event** — the event that started the run.
- **Details** — trigger, version, record, start and finish times, attempt, who started it and who it **Ran as**. **Open in event log** jumps to the event.

## Fix and retry
1. Read the error on the failed step. Common causes are a missing permission for the owner or service account, or an empty value in a step input.
2. Fix the workflow and publish it, or fix the data the step needs.
3. On the run, click **Retry**. The run replays the workflow: blocks that already succeeded reuse their output and are not repeated.

To stop a run that is waiting or awaiting approval, click **Cancel**. Waiting blocks and pending approvals are cancelled.

## Good to know
- [Event log](/automation/events) lists every event the modules publish, and which workflows and webhooks it reached. Filter by **No workflow matched** to find out why a workflow didn't start.
- Turn on **Alert on dead-lettered runs** in [Automation settings](/automation/settings) to get notified when a run fails for good.
