---
title: Create a workflow
summary: Build an automation rule: pick a trigger, add optional conditions, add steps that run in order, and choose who the workflow runs as.
order: 10
keywords: [workflow, automation rule, automate, trigger, if this then that, when then, rule builder, zapier]
permissions: [automation.rules.read, automation.rules.create, automation.rules.update]
mcp_tools: [automation_rules_create, automation_rules_update, automation_catalog_read, automation_rules_list]
related: [choose-a-trigger-and-conditions, test-a-workflow, publish-and-turn-on-a-workflow, start-from-a-workflow-template]
---

A workflow says: when something happens, if conditions match, run these steps. For example: "when a deal is won, create a kick-off task". Workflows start as drafts and only run after you publish and turn them on.

## Before you start
- You need permission to create workflows.
- Steps run with the permissions of the workflow owner (or a service account), so the owner needs permission for whatever the steps do.

## Steps
1. Go to [Workflows](/automation/workflows) and click **New workflow**, or open [New workflow](/automation/workflows/new).
2. **1. Name** — enter a **Name** (for example "Deal won → kick-off task"), an optional **Description** and the **Module** it belongs to.
3. **2. Trigger** — choose what starts the workflow. See [Choose a trigger and conditions](/guide/automation/choose-a-trigger-and-conditions).
4. **3. Conditions** — optional. Add conditions so the workflow only continues when they match the event.
5. **4. Steps** — click **Add step**, search for an action and pick it. Fill in its inputs. Steps run in order.
   - In text inputs you can use values from the event, like `{{event.payload.field}}`, or from an earlier step, like `{{steps.<key>.output.id}}`.
   - Each step has a **Step key** that later steps use to refer to it.
   - Set **If this step fails** to **Stop the run (retry, then dead-letter)** or **Continue with the next step**.
   - Use the arrows to reorder steps.
6. **5. Settings** — set the **Scope** (whole organization, one branch, team, project or project type), the **Owner**, **Run as service account**, **Retries on failure**, **Max runs per hour**, and the safety switches.
7. Click **Create workflow**. It is saved as a draft.

## Good to know
- Actions marked **destructive** (deletes, payments, sends to customers) only run if **Allow destructive and customer-facing steps** is on, in both the workflow and [Automation settings](/automation/settings). You can also **Ask the owner to approve each destructive step**.
- Actions marked **no access** need a permission the owner doesn't have. Actions marked **soon** are not available yet.
- **One run at a time per record** makes runs for the same record wait for each other.
- After creating, edit the workflow any time with **Edit**. Changes save automatically.
- Next: [Test a workflow](/guide/automation/test-a-workflow), then [Publish and turn on a workflow](/guide/automation/publish-and-turn-on-a-workflow).
