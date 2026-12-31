---
title: Track AI usage and spend
summary: See what your organization's AI calls cost, which features and people make them, how fast they are, what failed, and how close each AI connection is to its monthly limit.
order: 85
keywords: [ai usage, ai cost, ai spend, tokens, ai bill, openai cost, anthropic cost, llm usage, ai stats, ai dashboard, ai analytics, model usage, who uses ai, spend limit, ai budget]
permissions: [organizations.ai_usage.read]
mcp_tools: [organizations_ai_usage_read, organizations_ai_usage_events_list]
related: [connect-an-ai-provider, set-up-the-ai-assistant, manage-an-integration, review-agent-and-api-activity]
---

[AI usage](/admin/ai-usage) shows every AI call made on your organization's own AI keys (OpenAI, Anthropic and TypeSafe). That covers the AI assistant, proposal writing, support replies and the support AI agent, board diagrams, contract review, invoice import, automation AI steps and every other AI feature. Costs are estimates based on public model prices. Prompts and answers are never stored.

## Before you start
You need permission to see AI usage. Owners and Admins have it.

## Steps
1. Go to [AI usage](/admin/ai-usage) in the Admin panel under **Developers**.
2. Pick a period: **24 hours**, **7 days**, **30 days**, **90 days** or **This month**, or choose a **Custom range**.
3. Narrow the page with **All features**, **All apps**, **Any channel** and **All providers**. You can also click a feature, app, model, channel or person anywhere on the page to filter by it. Remove a filter with its **×**, or click **Clear all**.
4. On **Overview**, read:
   - **Estimated spend**, **AI calls**, **Success rate**, **Latency** and **People using AI**, each compared with the previous period of the same length.
   - **Usage over time**: spend, calls or tokens per day (per hour for 24 hours), split by feature.
   - **Calls and failures**: failed calls (provider errors) and calls blocked by a spend limit.
   - **This month**: each AI connection's spend since the 1st against its monthly limit, with the projected spend by the end of the month.
   - **By app**, **Features**, **People & agents**, **Models**, **How AI is reached**, **When AI is used**, **Response time**, **Top records** and **Errors**.
5. Open **Calls** to list every call. Filter by outcome or search by feature, model, tool or error, then click a call to see its tokens, cost, time, the person or agent it was made for, the record it was about and the connection it used.

## Good to know
- **Blocked** means the connection's monthly spend limit was reached, so the call never reached the provider. Raise the limit on the connection in [Integrations](/admin/integrations).
- Calls to models without a known price count as calls but add no cost.
- **Cache** in **Models** is the share of input tokens served from the provider's prompt cache, which is billed at a lower price.
- Calls made by background work (for example the support AI agent answering on its own, or work detection on new support messages) show as **Background work**. Calls from an automation show the workflow they ran in.
- History before AI usage tracking started was filled in from the assistant, campaign writing, automation steps and audit events. Older calls from audit events have the model and cost where those were logged, but no token counts.
