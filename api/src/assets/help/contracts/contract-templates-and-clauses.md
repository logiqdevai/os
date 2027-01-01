---
title: Manage contract templates, clauses and types
summary: Keep approved contract language in a clause library, build templates from it, and set defaults per contract type.
order: 70
keywords: [template, clause library, boilerplate, contract type, standard terms, approval rules, legal language]
permissions: [contracts.templates.manage, contracts.clauses.manage, contracts.types.manage, contracts.approval_rules.manage]
mcp_tools: [contracts_templates_list, contracts_clauses_list, contracts_templates_get, contracts_templates_create, contracts_templates_update, contracts_template_versions_create, contracts_template_versions_publish, contracts_templates_deprecate, contracts_clauses_get, contracts_clauses_usage, contracts_clauses_create, contracts_clauses_update, contracts_clause_versions_create, contracts_types_list, contracts_types_get, contracts_types_create, contracts_types_update, contracts_types_archive, contracts_types_unarchive, contracts_approval_rules_list, contracts_approval_rules_create, contracts_approval_rules_update, contracts_approval_rules_delete]
related: [create-a-contract, review-and-approve-a-contract]
---

[Templates & clauses](/contracts/templates) holds the approved structures and language for new contracts. Changes
never alter contracts already generated.

## Add a clause
1. Go to [Templates & clauses](/contracts/templates) and open the **Clauses** tab.
2. Click **New clause**. Enter the **Key** (for example `limitation_of_liability`), **Name**, **Category**, **When to use it** and the **Text**.
3. Click **Create clause**. Editing a clause later adds a new text version; old versions stay on the contracts that used them.

## Create a template
1. Open the **Templates** tab and click **New template**.
2. Enter the **Name**, pick the **Contract type** (or any type) and a **Description**.
3. Edit the sections. For each one, choose a **Library clause** or **Own text**. Use `{{variables}}` such as `{{customer.legal_name}}`. Mark sections **Optional** or **Appendix**.
4. Tick **Publish now** to make it usable for new contracts, then click **Create template**.

Template versions are immutable. Use **New version** and **Publish latest version** to update a template, and **Deprecate** to stop using it.

## Add a contract type
1. Open the **Types** tab and click **New type**.
2. Enter the **Name** (for example Retainer), the **Default renewal**, **Notice (days)** and **Default template**.
3. Click **Create type**.

## Add an approval rule
1. Open the **Approval rules** tab and click **New rule**.
2. Add **Conditions** (all must match) and **Steps** with an approver each, for example "High-value contracts need Legal".
3. Click **Create rule**.

## Good to know
- Each tab needs its own permission: templates, clauses, types or approval rules.
- The archive icon on a contract type hides it from pickers; existing contracts keep it. To bring one back, switch the **Types** filter from **Active** to **Archived** and click the restore icon on its row.
