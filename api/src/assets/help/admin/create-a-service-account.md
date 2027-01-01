---
title: Create a service account
summary: Give an integration, automation or AI agent its own identity with its own role and API keys.
order: 98
keywords: [service account, bot, robot user, integration user, machine user, non-human, agent identity, automation account]
permissions: [organizations.service_accounts.manage, users.roles.assign, organizations.api_keys.manage]
mcp_tools: [organizations_service_accounts_list, organizations_service_accounts_suspend, organizations_service_accounts_get, organizations_service_accounts_create, organizations_service_accounts_update, organizations_service_accounts_reactivate, organizations_service_accounts_revoke, organizations_service_accounts_role_assign, organizations_service_accounts_role_unassign]
related: [create-api-keys, confirm-sensitive-agent-calls, review-agent-and-api-activity]
---

A service account is a non-human identity for an integration, automation or AI agent. It has its own roles and keys, so its access can be limited and revoked on its own. Service accounts are not people and never appear in HR data.

## Before you start
You need permission to manage service accounts. To give it roles you need permission to assign roles, and to create keys, permission to manage API keys.

## Steps
1. Go to [Service accounts](/admin/service-accounts) and click **New service account**.
2. Enter a **Name** (for example `Support triage agent`) and its **Purpose**.
3. Pick a **Role**, or **Add later**. A role picked here applies to the whole organization; add scoped roles later.
4. Optionally set **Expires on**.
5. Click **Create**. You become its owner.
6. Open the service account. Under **Roles**, use **Assign role** to add more. Under **API keys**, click **New key** so the integration can authenticate. Copy the key; it is shown only once.

## Suspend or revoke
Open the service account and click **Suspend** to pause it, **Reactivate** to resume, or **Revoke** to end it for good.

## Good to know
- Without a role, a service account cannot do anything.
- When a service account calls a sensitive tool through MCP, the call waits for a person to confirm it. See [Confirm sensitive agent calls](/guide/ai-and-integrations/confirm-sensitive-agent-calls).
- The **Effective permissions** section shows exactly what it can do.
