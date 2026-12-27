---
title: Review Agent & API activity
summary: See every call made from outside the app - MCP tools used by AI agents, the AI assistant, and REST requests from API keys and service accounts.
order: 80
keywords: [api activity, agent activity, mcp log, api log, calls, requests, ai actions, what did the ai do, api usage, assistant activity]
permissions: [organizations.api_activity.read]
mcp_tools: [organizations_api_activity_list]
related: [confirm-sensitive-agent-calls, manage-mcp-connections, create-api-keys, review-the-audit-log]
---

[Agent & API activity](/admin/api-activity) lists every call made outside the normal app screens: tools used by AI agents through MCP, actions taken by the in-app AI assistant, and REST API requests from API keys, service accounts and scripts, and SCIM provisioning requests from your identity provider.

## Before you start
You need permission to read Agent & API activity.

## Steps
1. Go to [Agent & API activity](/admin/api-activity) in the Admin panel under **Developers**.
2. Pick a channel tab: **All channels**, **MCP**, **AI assistant** or **REST API**. Each tab shows the number of calls in the last 24 hours.
3. Search by tool, route or client, and filter by caller (**Members (MCP clients, user tokens)**, **API keys**, **Service accounts**, **SCIM provisioning (identity provider)**) and by status. SCIM calls show the token name as the caller.

Each row shows the tool or route, who made the call and through which client, when, how long it took, and the status:
**Awaiting confirmation**, **Succeeded**, **Failed**, **Denied**, **Rejected** or **Expired**.

## Good to know
- **Denied** means the caller did not have the permission. Nothing ran.
- Calls waiting for a person show a **Confirm** button. See [Confirm sensitive agent calls](/guide/ai-and-integrations/confirm-sensitive-agent-calls).
- For the full before-and-after of a change, open the event in the [Audit log](/admin/audit).
