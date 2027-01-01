---
title: Let the AI assistant answer customers
summary: Turn on AI answers per channel (suggest only or auto-reply), review AI drafts, and draft or summarize with AI in the inbox.
order: 120
keywords: [ai agent, ai assistant, chatbot, auto reply, ai suggestions, ai review, draft with ai, handover, take over, openai, ai model, ai settings, task approval, handover phrases]
permissions: [support.ai.configure, support.ai.use, support.conversations.reply]
mcp_tools: [support_channels_ai_agent_update, support_channels_automation_get, support_ai_suggestions_list, support_ai_suggestions_accept, support_ai_suggestions_reject, support_ai_sessions_list, support_ai_take_over, support_ai_status_get, support_ai_suggest_reply, support_ai_summarize, support_settings_get, support_settings_update]
related: [publish-help-center-articles, reply-to-support-conversations, add-a-chat-widget-to-your-website]
---

The support AI assistant answers customers from your published, public help center articles. You choose per channel whether it only suggests replies for a person to check, or replies on its own when it is confident.

## Before you start
- Your organization must connect its own AI provider key in [Integrations](/admin/integrations). Without it, the assistant does not answer and the screens tell you so.
- Changing AI answers on a channel needs permission to configure support AI. Using drafts, summaries and the review queue needs permission to use support AI.
- Write and publish public help center articles first. The assistant only answers from those. See [Publish help center articles for your customers](/guide/support/publish-help-center-articles).

## Turn on AI answers for a channel
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click an email, website widget, live chat or client portal channel to open it, then click **AI answers**.
3. Choose the **Mode**:
   - **Off** — people answer every message.
   - **Suggest only (an agent reviews)** — every customer message gets a draft in the AI review queue. Nothing is sent automatically.
   - **Auto-reply when confident** — the AI replies when it is confident and its answer is grounded in an article. Otherwise it hands over to your team with its draft.
4. For auto-reply, set **Minimum confidence (%)** and **Hand over after (answers)**.
5. Add **Extra handover phrases**, separated by commas. Words like "human", "agent" and "a person" always hand over.
6. Click **Done**. Changes are saved as you edit.

The channel page shows **AI off**, **AI suggests** or **AI auto-replies**.

## Review AI drafts
1. Go to [AI review](/support/ai-review).
2. Filter by status (for example **Waiting for review**) and kind (for example **Reply draft**).
3. For each draft, click **Send reply**, **Save as note** or **Reject**. Click **Edit** to change the text first, then **Send edited reply**.

## Organization-wide AI settings
On the **AI** tab of [Support settings](/support/settings?tab=ai) (needs **support.ai.configure**):
- **AI agent** allows channels to use the AI agent; each channel still turns it on for itself.
- **AI replies need approval** makes a person approve AI replies before they are sent.
- **AI tasks need approval** (on by default): channels that create work automatically propose tasks for a person to accept, edit or reject instead of creating them.
- **Model** is the model ID of your AI connection used for replies, summaries and drafts, for example `claude-sonnet-5-6`. It must belong to the connection's provider. Empty uses the connection's default model.
- **Create work automatically from (% sure)**: below this, a detected ticket or task becomes a proposal for a person. Empty leaves it to each channel's minimum.
- **Always hand over to a person when a customer says**: comma-separated phrases that make the AI hand the conversation to a person on every channel.

Changes are saved as you edit.

## When the AI is answering a conversation
A banner in the conversation says "AI assistant is answering" and how many answers it gave. Click **Take over**, or simply reply, to answer yourself. After a handover, the banner shows why the AI stopped.

## Draft and summarize yourself
- In the reply composer, click **Draft with AI** to get a suggested reply in the text box. Check it, change it and send. Without an AI provider, the composer shows related help articles instead.
- In the conversation's details panel, click **Summarize** for a short summary of the thread.

## Good to know
- The assistant finds articles by meaning, so customers don't need to use the article's words. This needs an OpenAI key in [Integrations](/admin/integrations) (also when replies are written with Anthropic); without it, articles are matched by words only.
- AI replies are labelled as AI, link the articles they used and never include internal notes.
- When the conversation's inbox serves a project, the assistant is told the project and client, and uses only general articles plus articles of that project. It never uses another project's articles.
