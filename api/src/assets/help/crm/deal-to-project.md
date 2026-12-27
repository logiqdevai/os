---
title: Start a project from a won deal
summary: Recipe - create a project prefilled from a CRM deal, so delivery starts with the right customer, budget and description.
order: 45
keywords: [deal to project, kickoff, start delivery, won deal project, handover]
permissions: [crm.deals.read, projects.projects.create]
mcp_tools: [crm_deals_get, projects_projects_create]
related: [manage-deals, contract-to-project, lead-to-proposal]
---

When a deal is won, hand it over to delivery by creating a project from it. The project is linked to the deal.

## Before you start
- You need permission to read deals and to create projects.

## Steps
1. Go to [Deals](/crm/deals) and open the deal.
2. In **Details**, find **Project** and click **Create project**.
3. The new project form opens with the deal picked under **From a deal**. Name, customer, project manager, budget (from the deal value) and description are filled in.
4. Optionally pick a project template, check the details and create the project.

You can also start from [New project](/projects/new) and pick the deal under **From a deal**.

## Good to know
- A deal has one project. Once linked, the deal page shows the project under **Project** instead of the button.
- Budget fields need permission to manage project budgets.
- To show the project to the customer in the client portal, set its visibility to **Visible to the customer**.
