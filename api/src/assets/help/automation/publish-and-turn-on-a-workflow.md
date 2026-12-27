---
title: Publish and turn on a workflow
summary: Publish a draft as a new version, turn the workflow on or off, and restore or discard versions.
order: 40
keywords: [publish workflow, enable workflow, turn on automation, disable, versions, rollback, discard changes, export workflow]
permissions: [automation.rules.enable, automation.rules.update, automation.rules.delete]
mcp_tools: [automation_rules_publish, automation_rules_enable, automation_rules_delete]
related: [test-a-workflow, create-a-workflow, review-workflow-runs-and-fix-errors]
---

Workflows start as drafts. Publishing creates a version that can run. Turning the workflow on makes it react to its trigger.

## Before you start
- You need permission to enable workflows to publish and to turn them on or off.

## Publish
1. Open the workflow from [Workflows](/automation/workflows).
2. Click **Publish**.
3. Describe **What changed?** (for example "Added an approval step") and click **Publish**.

The new version replaces the live one. Runs already in progress finish on their version.

## Turn it on or off
- On the workflow page, use the **On** / **Off** switch in the header.
- Or use the switch in the **On** column on [Workflows](/automation/workflows). It is disabled until the workflow is published.

## Change a live workflow
1. Click **Edit**. Your changes are saved as a draft; the live version keeps running.
2. The workflow shows **Unpublished changes** until you publish them.
3. To drop the draft, choose **Discard unpublished changes** in **More actions**.

## Versions
The **Versions** tab lists every published version, marked **Live** for the current one. Click **Restore as new version** to publish an older definition again. History is never rewritten.

## Good to know
- **More actions** also has **Export JSON**, **Duplicate**, **Archive** and **Delete**. Archiving disables the workflow and hides it, but keeps its history. Deleting removes the workflow, its versions and its run history for good.
- Import an exported workflow with **Import** on [Workflows](/automation/workflows).
