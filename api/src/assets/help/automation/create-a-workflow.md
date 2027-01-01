---
title: Create a workflow
summary: Build a workflow on the canvas: pick a trigger, add blocks from the library, connect them, and choose who the workflow runs as.
order: 10
keywords: [workflow, automation rule, automate, trigger, if this then that, when then, rule builder, zapier, n8n, make, canvas, flow builder, blocks]
permissions: [automation.rules.read, automation.rules.create, automation.rules.update]
mcp_tools: [automation_rules_create, automation_rules_update, automation_catalog_read, automation_blocks_tool_get, automation_rules_list, automation_rules_duplicate, automation_rules_import, automation_rules_export]
related: [use-workflow-blocks, choose-a-trigger-and-conditions, test-a-workflow, publish-and-turn-on-a-workflow, start-from-a-workflow-template, run-a-workflow-from-a-record]
---

A workflow says: when something happens, run these blocks. For example: "when a ticket arrives, let the AI classify it, then route billing tickets to finance and bugs to a task". You build it on a canvas: blocks are connected from their output ports, so a flow can branch, loop over lists, wait and join again. Workflows start as drafts and only run after you publish and turn them on.

## Before you start
- You need permission to create workflows.
- Blocks run with the permissions of the workflow owner (or a service account), so the owner needs permission for whatever the blocks do.

## Steps
1. Go to [Workflows](/automation/workflows) and click **New workflow**, or open [New workflow](/automation/workflows/new).
2. Type a name at the top (for example "Deal won → kick-off task").
3. The **Trigger** block is selected. In the right panel choose what starts the workflow. See [Choose a trigger and conditions](/guide/automation/choose-a-trigger-and-conditions).
4. Add blocks from the library on the left:
   - **Blocks** has the built-in blocks: logic (If / Else, Switch, For each, Merge, Filter, Aggregate, Stop), flow control (Wait, Wait for event, Require approval, Run workflow), data (Set values), AI (AI step, AI agent), people (Create task and wait) and communication (Send notification, Send email or SMS, Post to channel, Call webhook), plus common app actions.
   - **All app actions** lists every action of the app (the same actions as the MCP tools): create an invoice, update a deal, list tasks and so on. They are grouped by module and record type; click a module to open it. Narrow the list with the search, the module filter, and **Read only**, **Changes data** or **I can use**.
   - Click a block to add it after the selected block (it is connected for you), or drag it onto the canvas.
5. Connect blocks by dragging from an output port (the dot on the right of a block) to another block. Blocks with several outcomes have one port per outcome, for example **Yes** and **No** on If / Else.
6. Select a block to fill in its inputs in the right panel. In text inputs, click the variable button to insert values from the trigger or from earlier blocks, like `{{event.payload.name}}` or `{{steps.find_tasks.output.data}}`. See [Use workflow blocks](/guide/automation/use-workflow-blocks).
7. Click **Settings** for the description, module, scope, owner, run-as service account, retries, rate limit and the safety switches.
8. Click **Create workflow**. It is saved as a draft, and from then on every change saves automatically.

## Good to know
- To move a block, drag it; to remove a block or a connection, select it and press **Delete**. **Tidy** lays the blocks out in columns from left to right, with branches side by side, and fits them in view.
- A block with a warning sign is missing a required input or needs a permission you don't have. Problems are listed at the top; the draft is not saved until they are fixed.
- Blocks marked **destructive** (deletes, payments, sends to customers) only run if **Allow destructive and customer-facing blocks** is on, in both the workflow settings and [Automation settings](/automation/settings). You can also **Ask the owner to approve each destructive block**.
- **One run at a time per record** makes runs for the same record wait for each other.
- You can also ask the AI assistant or another AI agent to build a workflow. It reads the block library first (`automation_catalog_read`). If the workflow it sends has problems, every problem is listed in one answer: the block, the input it expects and the shape of that input. Then it can fix them all at once. The workflow is created as a draft for you to review.
- Next: [Test a workflow](/guide/automation/test-a-workflow), then [Publish and turn on a workflow](/guide/automation/publish-and-turn-on-a-workflow).
