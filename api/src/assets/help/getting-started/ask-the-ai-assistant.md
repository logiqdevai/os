---
title: Ask the AI assistant
summary: Open Ask AI from the top bar to get how-to answers from the Guide, or let the assistant do work for you with your own permissions.
order: 25
keywords: [ai, assistant, chat, ask ai, help, copilot, sparkles, chatbot, do it for me, this page, current page, context]
related: [set-up-the-ai-assistant, choose-what-ai-agents-may-do, get-help, connect-an-ai-provider, confirm-sensitive-agent-calls]
---

The AI assistant is a chat panel inside Logiqdev OS. Ask it how to do something and it answers from this Guide, with links you can click. Ask it to do something and it can act for you, using the same tools that AI agents use, and only what your own permissions allow.

## Before you start
- Your organization must have an AI provider connected (OpenAI or Anthropic). See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider).
- You need permission to use the assistant (permission key `platform.assistant.use`). If you do not see **Ask AI**, ask an administrator.

## Ask a question
1. Click **Ask AI** (the sparkles icon) in the top bar. The chat panel opens on the right, next to the page, so you can keep working while you chat. Click **Ask AI** again, or the close button in the panel, to close it.
2. Type your question, for example "How do I invite a colleague?" or "How do I turn on dark mode?".
3. Read the answer. Click a link in it to open the right page or the full Guide article.

## Let it do the work
1. In the chat, describe what you want, for example "Create a task to call Acme tomorrow and assign it to me" or "Which invoices are overdue?".
2. The assistant looks things up and makes changes using your permissions. It cannot see or change anything you could not see or change yourself.
3. Before any change (creating, editing, sending, deleting…), it shows a card with the action and its details, and **Cancel**, **Always allow** and **Approve** buttons. Nothing changes until you click **Approve**. Sensitive actions are marked **Sensitive**: check them with extra care.
4. Click **Always allow** to approve the action and let your AI agents (the assistant and your connected MCP clients) run it without asking from now on. Those actions show **Allowed automatically** in the chat. **Always allow** is not offered for sensitive actions, or when your organization requires approval for the action.
5. Looking things up (lists, records, reports) needs no approval. Click a card to see what the assistant read.

## Choose what it may do
Open the **⋯** menu at the top of the panel and click **Tool permissions** to set each action to **Always allow**, **Ask** or **Never**. The same choices apply to the MCP clients you connected, such as Claude or ChatGPT. See [Choose what AI agents may do](/guide/ai-and-integrations/choose-what-ai-agents-may-do).

## Short prompts on the page you are on
The assistant knows which page you are on and which record it shows (a channel, deal, project, task…), so you can keep prompts short:
- In a channel or direct message in [Messages](/messages): "create a poll about lunch" creates the poll and posts it in that conversation; "tell everyone the meeting moved to 3pm" posts that message there.
- On a project: "add a task to review the designs" adds it to that project.
- On a deal, company, contact or lead: "draft an invoice for 2,000 EUR" or "remind me to follow up on Friday" is for that record.
- "this lead", "this invoice" or "here" mean the record on the page.

The assistant fills in details you left out (for example a poll question and its options). Check them on the approval card and click **Cancel** if they are not right. To act somewhere else, name it: "create a poll in #general".

## Chats
- Your conversations are private to you.
- Click **New chat** (the speech bubble with a plus) when you change topic, so earlier messages do not confuse the answer.
- Click **Chat history** (the clock) to open a past chat or delete it.
- To keep or share a chat, open the **⋯** menu and click **Copy as Markdown**. It copies your prompts, the answers and the actions with their results.

## Good to know
- Questions about your organization's own knowledge ("what's our refund policy?") are answered from your Docs pages and published help center articles, found by meaning, with links to the pages it used. Only pages and articles you may open are used. See [Ask the docs a question with AI](/guide/docs/ask-the-docs).
- The assistant uses your organization's default AI connection, so your organization's own OpenAI or Anthropic account is billed.
- Every action it takes is recorded. Administrators see its tool calls in [Agent & API activity](/admin/api-activity) with the channel **AI assistant**, and changes appear in the [Audit log](/admin/audit) like any other change.
- AI can make mistakes. Check important results, especially before you approve an action.
