---
title: Set a project budget and track hours
summary: Give a project an hours and money budget, and see logged hours against it.
order: 40
keywords: [budget, hours budget, cost, burn, money, estimate, overrun]
permissions: [projects.projects.manage_budgets, projects.finance.read, projects.projects.update]
mcp_tools: [projects_projects_update, projects_portfolio_read]
related: [create-a-project, post-a-project-status-update]
---

A project can have a budget in hours and a budget in money. Logged time is compared with the hours budget so you can see
how much of it is used.

## Before you start
- You need permission to manage project budgets. Without it the budget fields are hidden.
- To see or set the money amount you also need access to project finances. Without it you only see **Budget (hours)**.

## Steps
1. Go to [All projects](/projects) and open the project.
2. Open the **Settings** tab.
3. Fill in **Budget (hours)**, **Budget (amount)** and **Currency**.
4. Changes save automatically. Watch for "Saved" above the form.

You can also set the budget when you [create the project](/guide/projects/create-a-project).

## Track the budget
- On the project's **Overview** tab, the **Progress** card shows hours logged against the hours budget, for example
  "120h of 240h". The bar turns orange above 85% and red above 100%.
- [Overview](/projects/overview) (the portfolio) has a **Hours vs budget** section for all active projects.
- The **Budget** column in [All projects](/projects) is shown only to people with access to project finances.

## Good to know
- Hours come from time entries logged on the project's tasks.
- When a project is created from a deal, the deal value is used as the money budget.
