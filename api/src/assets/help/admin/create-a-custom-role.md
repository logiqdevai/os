---
title: Create a custom role
summary: Build your own role from a template or from scratch, choose its permissions and publish it.
order: 35
keywords: [custom role, new role, permissions, role editor, clone role, edit role, system role, reset role, deprecate role, access level]
permissions: [users.roles.read, users.roles.manage]
mcp_tools: [users_roles_create, users_roles_update, users_roles_publish, users_roles_reset, users_roles_get, users_roles_version_get]
related: [assign-roles-to-a-member, check-someones-access, add-a-permission-exception]
---

Roles are bundles of permissions. Logiqdev OS comes with system roles. You can change them, or create custom roles for your own job titles, such as "Senior designer".

## Before you start
You need permission to manage roles. You can only add permissions you hold yourself.

## Create a role
1. Go to [Roles](/admin/roles) and click **New role**.
2. Under **Start from**, pick **Blank role** or an existing role to copy its permissions.
3. Enter the **Name**, **Role type**, **Intended for** and **Description**.
4. Click **Create draft**. The role editor opens.
5. In the permission list, tick the permissions the role should give. Use **Search permissions…** and **Only selected** to find them, or **Allow everything in** a module at once. Permissions marked **Sensitive** deserve extra care.
6. Click **Publish**. Add a short **Version note** if you like, then confirm.

A draft grants nothing until you publish it. Draft changes save automatically.

## Change a role
1. Open the role from [Roles](/admin/roles).
2. Change its permissions.
3. Click **Publish new version**. Everyone who holds the role gets exactly these permissions right away, and a new version is recorded under **Published versions**.

## System roles
- You can change the permissions of system roles for your organization. They then show **Customized**.
- **Reset to default** removes your changes and gives everyone who holds it the standard permissions again.
- To keep the original and make your own variant, use **Clone** (or **Clone as a custom role** in the list).

## Retire a role
Click **Deprecate**. People who hold it keep it, but it can no longer be assigned. Remove it from members to take the access away.

## Good to know
- The [Permission catalog](/admin/permissions) lists every permission the product checks, with a description. Organizations cannot add new keys.
- Before you publish, test a role with [Check someone's access](/guide/admin/check-someones-access).
