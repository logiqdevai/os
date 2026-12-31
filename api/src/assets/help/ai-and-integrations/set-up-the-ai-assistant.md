---
title: Set up the AI assistant for your team
summary: Connect an AI provider, give people permission to use the assistant, and see what it does.
order: 15
keywords: [ai assistant, enable assistant, ask ai, turn on ai, ai permission, who can use ai, ai cost, ai billing, spend limit, ai budget]
permissions: [organizations.integrations.manage, users.roles.manage, organizations.api_activity.read, organizations.mcp_tools.manage]
related: [ask-the-ai-assistant, choose-what-ai-agents-may-do, connect-an-ai-provider, create-a-custom-role, review-agent-and-api-activity]
---

The AI assistant (**Ask AI** in the top bar) answers how-to questions from the Guide and can do work for people with their own permissions. As an administrator, you decide who can use it and which AI account pays for it.

## Steps
1. **Connect an AI provider.** In [Integrations](/admin/integrations), connect OpenAI or Anthropic and mark it as the default AI connection. See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider).
2. **Check access.** The built-in roles already include the permission to use the assistant (key `platform.assistant.use`). In [Roles](/admin/roles), add it to your custom roles that should have it, or remove it where the assistant should not be used, then publish. See [Create a custom role](/guide/admin/create-a-custom-role).
3. **Set workspace rules (optional).** In [MCP tool permissions](/admin/mcp/tool-permissions) (Admin → Developers), choose for each action that changes data whether members choose for themselves, every run must be confirmed (**Always ask**), or no AI agent may **Never** run it. The rules apply to the assistant and to every other AI agent: MCP clients such as Claude or ChatGPT, service accounts and API keys. You need the permission key `organizations.mcp_tools.manage` (Owner and Admin have it). See [Choose what AI agents may do](/guide/ai-and-integrations/choose-what-ai-agents-may-do).
4. **Tell your team.** Members now see **Ask AI** (the sparkles icon) in the top bar.

## What the assistant can and cannot do
- It acts only with the permissions of the person using it. It cannot see or change anything that person could not.
- It only uses modules your organization has turned on.
- Before any change (creating, editing, sending, deleting…) it asks the person to **Approve** or **Cancel**, unless that person set the action to **Always allow** and your workspace rules allow it. Sensitive actions are marked **Sensitive** and always ask. Looking things up needs no approval.
- Actions set to **Never** (by the person or by your workspace rules) are hidden from the assistant and refused.
- These permissions can only be changed in the app, never through MCP, so an AI agent cannot give itself more freedom.
- Conversations are private to each person.

## Costs
The assistant uses your organization's default AI connection, so your own OpenAI or Anthropic account is billed. Check usage on the connection's page under **Usage (30 days)**.

To keep costs low, every request starts on the connection's **Default model** (for example `gpt-6-luna`). The assistant moves to the **Model for complex work** (for example `gpt-6.1-terra`) only for the rest of a request that turns out to be hard: a failed step, a workflow or invoice to build, a long task, or when you ask it to try again. Most requests never leave the low-cost model. Both models are set on the connection's page.

To cap the cost, set a **Monthly spend limit (USD)** under **Usage limits** on the connection's page. When it is reached, the assistant and other AI features pause until the next month or until you raise the limit. See [Manage an integration](/guide/ai-and-integrations/manage-an-integration).

## Keep an eye on it
- The assistant's tool calls appear in [Agent & API activity](/admin/api-activity) with the channel **AI assistant**.
- Changes it makes appear in the [Audit log](/admin/audit), under the person who asked.
