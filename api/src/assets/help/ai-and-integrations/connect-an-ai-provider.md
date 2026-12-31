---
title: Connect an AI provider (OpenAI or Anthropic)
summary: Connect your organization's own OpenAI or Anthropic account so AI features and the AI assistant can work.
order: 10
keywords: [openai, anthropic, typesafe, jev, classifier, claude, chatgpt, gpt, api key, ai key, llm, model, ai settings, enable ai, default model]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [manage-an-integration, track-ai-usage-and-spend, set-up-the-ai-assistant, ask-the-ai-assistant, set-up-your-workspace, create-tickets-and-tasks-from-messages]
---

AI features in Logiqdev OS, such as drafting, classification, automation AI steps and the AI assistant, use your organization's own AI account. You bring your own key, so usage is billed by OpenAI or Anthropic directly to you.

## Before you start
- You need permission to manage integrations.
- Create an API key in your provider's console:
  - **OpenAI**: a key that starts with `sk-`.
  - **Anthropic**: a key that starts with `sk-ant-`.

## Steps
1. Go to [Integrations](/admin/integrations) and pick the **AI** tab.
2. Under **Available providers**, find **OpenAI** or **Anthropic** and click **Connect**. (If one is already connected, the button says **Add another**.) Use **Get a key** to open the provider's key page.
3. Give the connection a **Name**, for example `OpenAI - main`.
4. Paste the **API key**.
5. Check the settings:
   - **Default model**: the model every AI feature uses. OpenAI starts with `gpt-6-luna`; Anthropic starts with `claude-haiku-5-5`. Both are low-cost models that handle most requests well. You can change it to any model your account can use.
   - **Model for complex work**: the AI assistant starts every request on the default model and moves to this one when the work turns out to be hard: a step that failed, a workflow or an invoice to build, a long multi-step task, or when you ask it to try again. OpenAI starts with `gpt-6.1-terra`; Anthropic starts with `claude-sonnet-5-6`. Set it to the same model as the default model if the assistant should never switch.
   - OpenAI only: optional **Organization ID**, **Project ID**, **Base URL (proxy / Azure)** and **Embedding model**.
6. Your first AI connection always becomes the default. If you already have one, turn on **Use as the default AI connection** only if this account should replace it.
7. Click **Connect & verify**. Logiqdev OS checks the key with the provider.

The connection appears under **Connected** with the status **Connected**, and a **Default** badge if it is the default.

## Which connection is used?
- Every AI feature uses the connection marked **Default** in the AI category. To switch from OpenAI to Anthropic (or back), open the other connection and click **Make default**.
- Semantic search (finding records by meaning) needs embeddings, which only OpenAI provides. If your default is Anthropic, keep an OpenAI connection too for search.

## Good to know
- Keys are stored encrypted. After saving, only a short hint of the key is shown.
- If AI features say the saved key cannot be read, the key was encrypted on a different environment of the app (for example, a test copy that shares the database). Enter the key again.
- To replace a key, test the connection, set a monthly spend limit or see usage, see [Manage an integration](/guide/ai-and-integrations/manage-an-integration).
- The AI assistant also uses the default AI connection. See [Set up the AI assistant](/guide/ai-and-integrations/set-up-the-ai-assistant).

## TypeSafe: a cheap classifier for Support
TypeSafe's **Jev** model answers yes / no and multiple-choice questions very fast and at a very low cost (only the text it reads is billed). It writes no text, so it never replaces OpenAI or Anthropic and can't be the default AI connection.

Support uses it to check each incoming customer message and decide whether it should become a ticket or a task. See [Create tickets and tasks from messages](/guide/support/create-tickets-and-tasks-from-messages). Without a TypeSafe connection, Support does the same check with the low-cost model of your OpenAI or Anthropic connection.

To connect it:
1. Create an API key at [console.typesafe.ai](https://console.typesafe.ai/keys).
2. In [Integrations](/admin/integrations), on the **AI** tab, find **TypeSafe** and click **Connect**.
3. Paste the **API key**. Keep the **Model** at `jev-1.16.0`: a pinned version gives the same answers until you change it. `jev-latest` follows TypeSafe's newest model.
4. Click **Connect & verify**.

A monthly spend limit and usage work as for the other AI connections.
