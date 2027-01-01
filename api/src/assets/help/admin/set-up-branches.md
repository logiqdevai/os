---
title: Set up branches
summary: Add offices, regions or units, set a headquarters, and limit roles and data to a branch.
order: 60
keywords: [branch, office, location, region, subsidiary, headquarters, hq, multi-location, country office]
permissions: [organizations.branches.read, organizations.branches.manage, organizations.branches.members.manage]
mcp_tools: [organizations_branches_list, organizations_branches_get, organizations_branches_create, organizations_branches_update, organizations_branches_archive, organizations_branches_restore, users_members_branches_add, users_members_branches_remove]
related: [set-up-teams, assign-roles-to-a-member, edit-organization-profile]
---

Branches are offices, regions or units inside your organization. Roles and data can be limited to a branch, and each branch can have its own timezone and currency.

## Before you start
You need permission to manage branches.

## Create a branch
1. Go to [Branches](/admin/branches) and click **New branch**.
2. Enter the **Name** (for example `Athens office`) and a short **Code** such as `ATH`.
3. Pick the **Kind** (for example **Office** or **Regional unit**) and the **Status**.
4. To nest it under another branch, pick a **Parent branch**. Otherwise keep **None (top level)**.
5. Turn on **Headquarters** for your main office. Only one branch can be the headquarters.
6. Fill in **Country**, **City**, **Timezone**, **Email**, **Phone** and **Currency** as needed.
7. Click **Create branch**.

The branch appears in the tree on the left. Click it to see its **Child branches**, **Members** and **Teams**.

## Add members to a branch
Open the member in [Members](/admin/members), go to **Roles & structure** and use **Add to branch**. Use **Make primary** for their main branch.

## Archive a branch
Select the branch and click **Archive**. It disappears from pickers and stays listed with an **Archived** badge. Click **Restore** to bring it back.

## Good to know
- To give a branch manager access only to their branch, assign their role with **One branch** or **Branch and its children**.
- Integrations, such as a payment account, can be limited to a branch.
