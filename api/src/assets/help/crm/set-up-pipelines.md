---
title: Set up pipelines and stages
summary: Create sales pipelines with their own stages, win probabilities and stale limits.
order: 80
keywords: [pipeline, stages, sales process, funnel, probability, won stage, lost stage, proposal accepted, auto win, mark won automatically]
permissions: [crm.pipelines.manage]
mcp_tools: [crm_pipelines_list, crm_pipelines_manage, crm_pipelines_get, crm_pipelines_update, crm_pipelines_set_stages, crm_pipelines_archive, crm_pipelines_restore]
related: [manage-deals, forecast-and-targets, crm-settings, proposal-acceptance]
---

Each pipeline has its own ordered stages. Every stage has a default win probability. Exactly one stage is the won
stage and one is the lost stage.

Every organization starts with three pipelines: **Sales** (the default, for new business), **Inbound quick sales**
(short cycles for inbound requests: New inquiry, Qualified, Quote sent, Follow-up) and **Renewals & upsell** (existing
customers: Up for renewal, Account review, Offer sent, Negotiation). Change, archive or replace them as you like.

## Before you start
- You need permission to manage pipelines.

## Create a pipeline
1. Go to [Pipelines & stages](/crm/pipelines) and click **New pipeline**.
2. Enter the **Name**, the **Currency** and a **Description**.
3. Turn on **Default pipeline** if deals created without a pipeline should land here.
4. Under **When the customer accepts a proposal for a deal**, choose what acceptance does (see below).
5. Click **Create pipeline**. It starts with the standard stages.

## Edit the stages
1. Click **Stages** on the pipeline.
2. Rename stages, set **Prob. %**, **Stale (days)** and **Color**. Use the arrows to reorder.
3. Click **Add stage** to add one, or remove a stage you do not need.
4. Click **Save stages**.

## Choose what an accepted proposal does
When a customer accepts a proposal that is linked to a deal, the deal can close by itself. Set this per pipeline in
**Edit details…**:

| Switch | On (default) | Off |
| -- | -- | -- |
| **Mark the deal won** | The deal moves to the won stage, with the proposal number in **Why we won**. | The deal stays in its stage. Close it yourself. |
| **Make the company a customer** | A prospect company moves to the customer lifecycle stage. | The company keeps its lifecycle stage. |

**Make the company a customer** only applies while **Mark the deal won** is on. The proposal page tells you what will
happen before the customer accepts. The deal owner gets a "Deal won" notification that names the proposal.

## Good to know
- Use **Edit details…** to change the name, currency, description or what an accepted proposal does, and **Make default** to change the default pipeline.
- **Archive** (in the pipeline's actions menu) hides a pipeline from deal forms and boards. Pipelines with open deals, and the default pipeline, cannot be archived. Closed deals keep their history.
- Archived pipelines are listed under **Archived** at the bottom of [Pipelines & stages](/crm/pipelines). Click the restore icon next to one to bring it back.
- Probabilities drive the weighted values in [Forecast](/crm/forecast).
