---
title: Set up the AI assistant for your team
summary: Connect an AI provider, give people permission to use the assistant, and see what it does.
order: 15
keywords: [ai assistant, enable assistant, ask ai, turn on ai, ai permission, who can use ai, ai cost, ai billing, spend limit, ai budget]
permissions: [organizations.integrations.manage, users.roles.manage, organizations.api_activity.read]
related: [ask-the-ai-assistant, connect-an-ai-provider, create-a-custom-role, review-agent-and-api-activity]
---

The AI assistant (**Ask AI** in the top bar) answers how-to questions from the Guide and can do work for people with their own permissions. As an administrator, you decide who can use it and which AI account pays for it.

## Steps
1. **Connect an AI provider.** In [Integrations](/admin/integrations), connect OpenAI or Anthropic and mark it as the default AI connection. See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider).
2. **Check access.** The built-in roles already include the permission to use the assistant (key `platform.assistant.use`). In [Roles](/admin/roles), add it to your custom roles that should have it, or remove it where the assistant should not be used, then publish. See [Create a custom role](/guide/admin/create-a-custom-role).
3. **Tell your team.** Members now see **Ask AI** (the sparkles icon) in the top bar.

## What the assistant can and cannot do
- It acts only with the permissions of the person using it. It cannot see or change anything that person could not.
- It only uses modules your organization has turned on.
- Before any change (creating, editing, sending, deleting…) it asks the person to **Approve** or **Cancel**. Sensitive actions are marked **Sensitive**. Looking things up needs no approval.
- Conversations are private to each person.

## Costs
The assistant uses your organization's default AI connection, so your own OpenAI or Anthropic account is billed. Check usage on the connection's page under **Usage (30 days)**.

To cap the cost, set a **Monthly spend limit (USD)** under **Usage limits** on the connection's page. When it is reached, the assistant and other AI features pause until the next month or until you raise the limit. See [Manage an integration](/guide/ai-and-integrations/manage-an-integration).

## Keep an eye on it
- The assistant's tool calls appear in [Agent & API activity](/admin/api-activity) with the channel **AI assistant**.
- Changes it makes appear in the [Audit log](/admin/audit), under the person who asked.
