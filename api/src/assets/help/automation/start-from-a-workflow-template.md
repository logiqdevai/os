---
title: Start from a workflow template
summary: Create a workflow from a ready-made recipe, or import and export workflows as JSON.
order: 80
keywords: [workflow template, automation recipe, examples, import workflow, export workflow, json, copy workflow]
permissions: [automation.rules.create]
mcp_tools: [automation_rules_create, automation_templates_list, automation_templates_create, automation_templates_delete]
related: [create-a-workflow, publish-and-turn-on-a-workflow]
---

Templates are recipes you can adapt in the builder, so you don't start from an empty page.

## Before you start
- You need permission to create workflows.

## Use a template
1. Go to [Overview](/automation).
2. In **Start from a template**, find a recipe. Each card shows what it does and its trigger.
3. Click **Use**. The builder opens with the template filled in.
4. Adjust the name, trigger and blocks (for example pick the people to notify), then click **Create workflow**.

Recipes include: deal won → kick-off task, urgent ticket alert, AI ticket triage with a Switch, proposal follow-up when it is not accepted within 3 days, one task per overdue invoice with a For each loop, a deal hand-over button with an approval, and more.

## Import and export
- To copy a workflow to another organization, open it, choose **Export JSON** in **More actions**, and save the file.
- To import, go to [Workflows](/automation/workflows), click **Import** and choose a JSON file exported from Logiqdev OS. The builder opens with the imported workflow.
- To copy a workflow within your organization, choose **Duplicate** in **More actions**.

## Good to know
- A workflow from a template or import starts as a draft. Test it, then publish and turn it on. See [Test a workflow](/guide/automation/test-a-workflow).
