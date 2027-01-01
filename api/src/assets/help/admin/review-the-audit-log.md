---
title: Review the audit log
summary: See who changed what, when and through which channel - the app, the API, AI agents or automation.
order: 75
keywords: [audit, audit trail, history, who changed, log, security log, compliance, track changes, activity log]
permissions: [organizations.audit.read]
mcp_tools: [organizations_audit_read, organizations_audit_events_get, organizations_audit_event_types_list]
related: [review-agent-and-api-activity, set-data-retention, run-an-access-review]
---

The [Audit log](/admin/audit) records every change to access, settings and data, from every channel. Entries cannot be edited or deleted.

## Before you start
You need permission to read the audit log. If your access is limited to some branches, you only see events from those branches.

## Steps
1. Go to [Audit log](/admin/audit).
2. Narrow the list:
   - Search by event, resource id, IP address or MCP tool.
   - Filter by event type, resource, person, actor type (**Person**, **Service account**, **System**), channel (**App**, **API**, **MCP**, **Automation**, **System**), outcome (**Success**, **Failure**, **Denied**) and date.
3. Click an event to see the details: who did it, from which IP address, the values before and after, and **Other events on this resource**.

For changes made by AI agents, the details also show the **MCP tool**, the **MCP client** and, for confirmed calls, who **Confirmed by**.

## Good to know
- Events marked **Sensitive** involve security or access, such as role changes or two-step verification resets.
- Audit events are never deleted. Under [Data retention](/admin/retention) you choose whether old ones are archived or anonymized.
- For a list of every call made by AI agents and API keys, see [Agent & API activity](/guide/ai-and-integrations/review-agent-and-api-activity).
