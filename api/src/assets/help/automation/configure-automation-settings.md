---
title: Configure automation settings
summary: Set run limits, retries, loop protection and history retention, and decide whether workflows may run destructive or customer-facing steps.
order: 90
keywords: [automation settings, rate limit, retries, backoff, loop protection, destructive actions, dead letter alert, run history retention, usage]
permissions: [automation.settings.manage, automation.actions.destructive.enable]
related: [create-a-workflow, review-workflow-runs-and-fix-errors, approve-workflow-steps]
---

Automation settings are guardrails for every workflow in your organization.

## Before you start
- You need permission to manage automation settings. Without it the page is read-only.
- Turning on destructive steps also needs permission to enable destructive actions.

## Steps
1. Go to [Settings](/automation/settings) in the Automation app.
2. Under **Limits & retries**, set:
   - **Runs per hour (organization)** — new runs above this are skipped as rate-limited.
   - **Runs per hour per workflow** — the default; a workflow can set its own.
   - **Loop protection depth** — how many workflow → event → workflow hops are allowed (1–10).
   - **Retries** and **Retry backoff (seconds)** — how often a failing run is retried before it is dead-lettered. The wait doubles with every attempt.
   - **Keep run history (days)**, **Keep event log (days)** and **Keep job runs (days)** — empty keeps forever; at least 7.
3. Under **Safety**, choose:
   - **Allow destructive and customer-facing steps** — deletes, payments and sends to customers.
   - **Require approval for destructive steps** — the workflow owner approves each one before it runs.
   - **Alert on dead-lettered runs** and **Alert the workflow owner**.

Changes are saved automatically after a short pause.

## Good to know
- **Usage (30 days)** at the top shows runs, steps executed, job runs, webhook deliveries and the busiest events.
- A workflow only runs destructive steps when both this setting and the workflow's own **Allow destructive and customer-facing steps** are on.
