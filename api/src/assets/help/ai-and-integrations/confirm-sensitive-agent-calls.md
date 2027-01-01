---
title: Confirm sensitive agent calls
summary: Approve or reject actions that AI agents and service accounts ask to run, such as sending, deleting or payments.
order: 85
keywords: [confirm, approve, reject, human in the loop, sensitive action, agent approval, awaiting confirmation, safety, ai approval]
permissions: [organizations.api_activity.read]
mcp_tools: [organizations_api_activity_list, organizations_api_activity_reject]
related: [review-agent-and-api-activity, choose-what-ai-agents-may-do, create-a-service-account, ask-the-ai-assistant, connect-claude-or-chatgpt]
---

Some tools are sensitive: they send something, delete data, move money or change access. Logiqdev OS makes sure a person agrees before they run. Other actions that change data ask too, unless they are set to **Always allow** (see [Choose what AI agents may do](/guide/ai-and-integrations/choose-what-ai-agents-may-do)).

## Who confirms what
- **You, in your AI client.** When an AI client you connected (Claude, ChatGPT…) may call a tool that needs confirmation, the tool is marked so the client asks you first. The client decides how it asks.
- **You, in the AI assistant.** The assistant shows a card with **Approve** and **Cancel** before such an action. See [Ask the AI assistant](/guide/getting-started/ask-the-ai-assistant).
- **A person, in Agent & API activity.** When a service account or an API key (with no person to ask) calls a sensitive tool, or a tool your organization set to **Always ask**, the call is parked with the status **Awaiting confirmation** until someone confirms it.
- Tools set to **Never** are refused for every caller and never wait for confirmation.

## Confirm a waiting call
1. Go to [Agent & API activity](/admin/api-activity). If calls are waiting, a banner says so; click **Review**.
2. Check the call: the tool, its inputs and the caller.
3. Click **Confirm**, then **Confirm and run**. The tool runs now as the original caller, with that caller's permissions, not yours.
4. Or click the reject button (X), then **Reject**. The agent is told the call was rejected and nothing runs.

## Before you start
You need permission to read Agent & API activity, and also the permission the tool itself needs.

## Good to know
- If you confirm but the tool fails, you see **Confirmed, but the tool failed** and the row shows the error.
- Calls not confirmed in time get the status **Expired**.
- The audit log records who confirmed each call.
