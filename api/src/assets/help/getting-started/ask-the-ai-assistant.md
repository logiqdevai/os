---
title: Ask the AI assistant
summary: Open Ask AI from the top bar to get how-to answers from the Guide, or let the assistant do work for you with your own permissions.
order: 25
keywords: [ai, assistant, chat, ask ai, help, copilot, sparkles, chatbot, do it for me]
related: [set-up-the-ai-assistant, get-help, connect-an-ai-provider, confirm-sensitive-agent-calls]
---

The AI assistant is a chat panel inside Logiqdev OS. Ask it how to do something and it answers from this Guide, with links you can click. Ask it to do something and it can act for you, using the same tools that AI agents use, and only what your own permissions allow.

## Before you start
- Your organization must have an AI provider connected (OpenAI or Anthropic). See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider).
- You need permission to use the assistant (permission key `platform.assistant.use`). If you do not see **Ask AI**, ask an administrator.

## Ask a question
1. Click **Ask AI** (the sparkles icon) in the top bar. The chat panel opens on the right.
2. Type your question, for example "How do I invite a colleague?" or "How do I turn on dark mode?".
3. Read the answer. Click a link in it to open the right page or the full Guide article.

## Let it do the work
1. In the chat, describe what you want, for example "Create a task to call Acme tomorrow and assign it to me" or "Which invoices are overdue?".
2. The assistant looks things up and makes changes using your permissions. It cannot see or change anything you could not see or change yourself.
3. Before any change (creating, editing, sending, deleting…), it shows a card with the action and its details, and **Approve** and **Cancel** buttons. Nothing changes until you click **Approve**. Sensitive actions are marked **Sensitive**: check them with extra care.
4. Looking things up (lists, records, reports) needs no approval. Click a card to see what the assistant read.

## Chats
- Your conversations are private to you.
- Click **New chat** (the speech bubble with a plus) when you change topic, so earlier messages do not confuse the answer.
- Click **Chat history** (the clock) to open a past chat or delete it.
- The assistant knows which page you are on, so you can ask about "this lead" or "this invoice".

## Good to know
- The assistant uses your organization's default AI connection, so your organization's own OpenAI or Anthropic account is billed.
- Every action it takes is recorded. Administrators see its tool calls in [Agent & API activity](/admin/api-activity) with the channel **AI assistant**, and changes appear in the [Audit log](/admin/audit) like any other change.
- AI can make mistakes. Check important results, especially before you approve an action.
