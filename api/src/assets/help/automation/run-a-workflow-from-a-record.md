---
title: Run a workflow from a record
summary: Add a "Run workflow" button to deals, companies, contacts, leads, tickets, projects or tasks, and start a workflow for that record with one click.
order: 45
keywords: [run workflow button, record button, run on record, manual workflow, one click automation, deal button, ticket button, playbook]
permissions: [automation.rules.run, automation.rules.update]
mcp_tools: [automation_rules_for_record, automation_rules_run_for_record]
related: [choose-a-trigger-and-conditions, create-a-workflow, publish-and-turn-on-a-workflow]
---

Some workflows should start when a person decides, for a specific record: "hand this deal over to delivery", "escalate this ticket". Give such a workflow a **Run workflow** button on the records it is for.

## Before you start
- Setting up the button needs permission to update workflows. Using it needs permission to run workflows.

## Set up the button
1. Open the workflow in the builder and select the **Trigger** block.
2. Under **Starts when**, choose **Run manually**.
3. Under **Run workflow button on**, pick the record type: deals, companies, contacts, leads, support tickets, projects or tasks.
4. Build the rest of the workflow. The record's id is `{{event.entity_id}}`; use it in blocks such as **Update deal** or in an app action that reads the record.
5. Publish the workflow and turn it on.

## Run it
1. Open a record of that type, for example a deal.
2. Click **Run workflow** and pick the workflow.
3. A message confirms that it started, with a link to the run.

## Good to know
- Only published workflows that are turned on appear in the menu. The button is hidden when there are none, or when you can't run workflows.
- The run is recorded as started by you and runs as the workflow's owner or service account.
