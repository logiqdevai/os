---
title: Set up pipelines and stages
summary: Create sales pipelines with their own stages, win probabilities and stale limits.
order: 80
keywords: [pipeline, stages, sales process, funnel, probability, won stage, lost stage]
permissions: [crm.pipelines.manage]
mcp_tools: [crm_pipelines_list, crm_pipelines_manage]
related: [manage-deals, forecast-and-targets, crm-settings]
---

Each pipeline has its own ordered stages. Every stage has a default win probability. Exactly one stage is the won
stage and one is the lost stage.

## Before you start
- You need permission to manage pipelines.

## Create a pipeline
1. Go to [Pipelines & stages](/crm/pipelines) and click **New pipeline**.
2. Enter the **Name**, the **Currency** and a **Description**.
3. Turn on **Default pipeline** if deals created without a pipeline should land here.
4. Click **Create pipeline**. It starts with the standard stages.

## Edit the stages
1. Click **Stages** on the pipeline.
2. Rename stages, set **Prob. %**, **Stale (days)** and **Color**. Use the arrows to reorder.
3. Click **Add stage** to add one, or remove a stage you do not need.
4. Click **Save stages**.

## Good to know
- Use **Edit details…** to change the name, currency or description, and **Make default** to change the default pipeline.
- **Archive** (in the pipeline's actions menu) hides a pipeline from deal forms and boards. Pipelines with open deals, and the default pipeline, cannot be archived. Closed deals keep their history.
- Archived pipelines are listed under **Archived** at the bottom of [Pipelines & stages](/crm/pipelines). Click the restore icon next to one to bring it back.
- Probabilities drive the weighted values in [Forecast](/crm/forecast).
