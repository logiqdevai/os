---
title: Create a project from a contract
summary: Recipe - start the delivery project from a contract, so the project and the contract are linked and the customer, budget and deal are filled in.
order: 90
keywords: [contract to project, start project, delivery, kickoff, link project, create project]
permissions: [contracts.contracts.update, projects.projects.create]
mcp_tools: [projects_projects_create, contracts_contracts_update, contracts_projects_link, contracts_projects_unlink]
related: [deal-to-project, proposal-to-contract, contract-parties-and-signers, create-a-project]
---

When the contract is agreed, start delivery from it. The new project is linked to the contract, and to the deal the
contract's proposal was made for.

## Before you start
- You need permission to edit contracts and to create projects.

## Steps
1. Go to [All contracts](/contracts) and open the contract.
2. Click **Create project**. The [New project](/projects/new) page opens.
3. Under **From a contract** you see the contract. If the contract came from a proposal for a CRM deal, the deal is
   picked under **From a deal** too.
4. The name (the contract title), customer and budget (the contract's total value) are filled in. The project manager
   and description come from the deal.
5. Optionally pick a project template, check the details and click **Create project**.

## Link an existing project
1. Open the contract and go to the **Parties** tab.
2. Under **Linked projects**, click **Link a project** and pick the project. Or click **New** to create one, as above.

## Good to know
- **Create project** shows in the contract header while no project is linked. After that, use **Create another project**
  in the **More actions** menu (⋯), for example for a second phase.
- It is not offered on cancelled, terminated or superseded contracts.
- A deal has one project. If the deal already has one, the new project page warns you. Clear the deal to create the
  project from the contract only.
- A contract can have several linked projects. Use the unlink button in **Linked projects** to remove one.
- Budget fields need permission to manage project budgets. The contract value is only filled in when you can see it.
