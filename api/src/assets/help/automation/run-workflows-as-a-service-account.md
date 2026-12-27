---
title: Run workflows as a service account
summary: Let a workflow run with a service account's permissions instead of its owner's, and see which agents, API keys and service accounts call platform tools.
order: 70
keywords: [service account, run as, bot user, workflow permissions, api key, mcp, ai agents, tool calls, owner permissions]
permissions: [automation.rules.update, automation.service_accounts.manage, automation.rules.read]
mcp_tools: [automation_agents_overview, automation_rules_update]
related: [create-a-workflow, configure-automation-settings, review-workflow-runs-and-fix-errors]
---

By default a workflow runs with the permissions of its owner. If the owner leaves or loses a permission, the workflow starts failing. A service account is a non-human account with its own role, so the workflow keeps working no matter who built it.

## Before you start
- Service accounts are created and given permissions in [Service accounts](/admin/service-accounts) in Admin.
- Setting the run-as account on a workflow needs permission to update workflows.

## Set the run-as account
1. Open the workflow from [Workflows](/automation/workflows) and click **Edit**.
2. Under **5. Settings**, pick the account in **Run as service account**. Choose **No — run as the owner** to go back to the owner.
3. Publish the workflow.

The **Runs as** column on [Workflows](/automation/workflows) and the **Ran as** field on each run show which identity was used.

## See who calls your tools
1. Go to [AI agents & MCP](/automation/agents).
2. Pick a period. You see **Tool calls**, **Failed or denied**, **Awaiting confirmation** and **From workflows**.
3. **Most used tools** and **Callers** (service accounts, API keys and MCP clients) show who does what. **Recent failed or denied calls** helps you find permission problems.
4. **Service accounts used by workflows** lists each account with its workflows, runs and failures. Click **Permissions & keys** to manage the account in Admin.

## Good to know
- Give a service account only the permissions its workflows need.
- Tool-call statistics need permission to read API activity. Without it you still see the service accounts your workflows run as.
- Sensitive tools wait for a person to confirm them. Click **Review in Admin** to see them.
