---
title: Test a workflow
summary: Try a workflow with a sample event as a dry run or a test run before it runs for real, or run it now by hand.
order: 30
keywords: [test workflow, dry run, simulate, sample event, try automation, run now, debug workflow]
permissions: [automation.rules.read, automation.rules.run]
mcp_tools: [automation_rules_test, automation_rules_run]
related: [create-a-workflow, publish-and-turn-on-a-workflow, review-workflow-runs-and-fix-errors]
---

Test a workflow before you turn it on. A test uses your latest unpublished changes, so you can check them before publishing.

## Before you start
- You need permission to view workflows. **Run now** needs permission to run workflows.

## Test with a sample event
1. Open the workflow from [Workflows](/automation/workflows).
2. Open **More actions** (the **…** button) and choose **Test with a sample event**.
3. Optionally paste an event payload as JSON. When it is empty, the trigger's sample is used.
4. Choose:
   - **Dry run** — evaluates the conditions and fills in the step inputs, but runs nothing.
   - **Test run** — runs the steps for real. Waits and approvals are skipped.
5. The run opens. It shows which conditions matched and what each step received and returned.

## Run it now
1. Choose **Run now** in **More actions**, or in the row menu on [Workflows](/automation/workflows).
2. Confirm. The published version runs live with an empty payload, as the workflow's run-as identity, and the run opens.

## Good to know
- A test run really executes the steps. Use a dry run when the steps would change real records or contact customers.
- Test runs and dry runs are listed with the mode **Test** or **Dry run** in [Runs](/automation/runs).
