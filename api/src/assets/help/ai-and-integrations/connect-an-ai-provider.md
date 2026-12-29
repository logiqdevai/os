---
title: Connect an AI provider (OpenAI or Anthropic)
summary: Connect your organization's own OpenAI or Anthropic account so AI features and the AI assistant can work.
order: 10
keywords: [openai, anthropic, claude, chatgpt, gpt, api key, ai key, llm, model, ai settings, enable ai, default model]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [manage-an-integration, set-up-the-ai-assistant, ask-the-ai-assistant, set-up-your-workspace]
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
   - **Default model**: the model AI features use. OpenAI starts with `gpt-5-mini`; Anthropic starts with `claude-haiku-5-5`. Both are low-cost models that handle the assistant's tool calls well. For harder work, change it to any model your account can use, such as `claude-sonnet-5-6` or `claude-opus-5-6` (higher cost).
   - OpenAI only: optional **Organization ID**, **Project ID**, **Base URL (proxy / Azure)** and **Embedding model**.
6. Turn on **Use as the default AI connection** if this is the account AI features should use.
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
