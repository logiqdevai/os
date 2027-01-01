---
title: Turn modules on or off
summary: Switch whole apps on or off for everyone, or block a single app for one member.
order: 50
keywords: [modules, apps, enable app, disable app, hide app, turn off crm, features, products, module access]
permissions: [organizations.modules.manage, users.members.manage]
mcp_tools: [organizations_modules_list, organizations_modules_set]
related: [set-up-your-workspace, check-someones-access, create-a-custom-role]
---

Each app (CRM, Projects, Billing, Support and so on) is a module. Turn off the ones your organization does not use, so menus stay simple.

## Before you start
You need permission to manage modules. To block a module for one member, you need permission to manage members.

## Turn a module on or off for everyone
1. Go to [Module access](/admin/modules).
2. Use the switch next to a module.
3. When you turn one off, confirm with **Disable**.

A disabled module disappears from navigation, the API and AI agent tools. Nobody can open it until you turn it back on. Its data is kept.

**Administration** is always on.

## Block a module for one member
1. Go to [Members](/admin/members) and open the member.
2. Open the **Modules** tab.
3. Turn a module off for this member. Turn it back on to follow the organization setting again.

## Good to know
- Turning a module on does not give anyone access by itself. Roles still decide what each person can do inside it.
- To find out why one person cannot open an app, use [Check someone's access](/guide/admin/check-someones-access).
