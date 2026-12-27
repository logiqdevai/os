---
title: Confirm sensitive agent calls
summary: Approve or reject sensitive actions that AI agents and service accounts ask to run, such as sending, deleting or payments.
order: 85
keywords: [confirm, approve, reject, human in the loop, sensitive action, agent approval, awaiting confirmation, safety, ai approval]
permissions: [organizations.api_activity.read]
mcp_tools: [organizations_api_activity_list]
related: [review-agent-and-api-activity, create-a-service-account, ask-the-ai-assistant, connect-claude-or-chatgpt]
---

Some tools are sensitive: they send something, delete data, move money or change access. Logiqdev OS makes sure a person agrees before they run.

## Who confirms what
- **You, in your AI client.** When an AI client you connected (Claude, ChatGPT…) calls a sensitive tool, the tool is marked so the client asks you to confirm first.
- **You, in the AI assistant.** The assistant shows a card with **Approve** and **Cancel** before a sensitive action. See [Ask the AI assistant](/guide/getting-started/ask-the-ai-assistant).
- **A person, in Agent & API activity.** When a service account (an automated agent with no person behind it) calls a sensitive tool, the call is parked with the status **Awaiting confirmation** until someone confirms it.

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
