---
title: Test a workflow
summary: Test one block with sample data while you build, try the whole workflow as a dry run or test run, or run it now by hand.
order: 30
keywords: [test workflow, test step, test block, pin sample, dry run, simulate, sample event, try automation, run now, debug workflow]
permissions: [automation.rules.read, automation.rules.run]
mcp_tools: [automation_rules_test, automation_rules_test_node, automation_rules_run]
related: [create-a-workflow, publish-and-turn-on-a-workflow, review-workflow-runs-and-fix-errors]
---

Test a workflow before you turn it on. A test uses your latest unpublished changes, so you can check them before publishing.

## Before you start
- You need permission to view workflows. **Run now** needs permission to run workflows.

## Test one block while you build
1. In the workflow builder, select a block.
2. At the bottom of its panel, under **Test this block**, edit the **Sample event payload** if needed.
3. Click **Test step**. Blocks that only read (lists, lookups, If / Else, Set values) run for real and show their output and the path they took. Blocks that write show what they would do; turn on **Really run it** to run them as you (needs permission to update workflows).
4. Click **Pin as sample output**. Later blocks use the pinned output when you test them, and the variable picker lists its fields (for example the fields of each item in a **For each** loop).

The test uses the saved draft, so the builder saves your changes first. A block with a green check passed its last test.

## Test with a sample event
1. Open the workflow from [Workflows](/automation/workflows).
2. Open **More actions** (the **…** button) and choose **Test with a sample event**.
3. Optionally paste an event payload as JSON. When it is empty, the trigger's sample is used.
4. Choose:
   - **Dry run** — evaluates the conditions and fills in the block inputs, but runs nothing.
   - **Test run** — runs the blocks for real. Waits and approvals are skipped.
5. The run opens. It shows which conditions matched, the path the run took, and what each block received and returned.

## Run it now
1. Choose **Run now** in **More actions**, or in the row menu on [Workflows](/automation/workflows).
2. Confirm. The published version runs live with an empty payload, as the workflow's run-as identity, and the run opens.

## Good to know
- A test run really executes the blocks. Use a dry run when they would change real records or contact customers.
- Test runs and dry runs are listed with the mode **Test** or **Dry run** in [Runs](/automation/runs).
