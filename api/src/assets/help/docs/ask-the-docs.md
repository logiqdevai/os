---
title: Ask the docs a question with AI
summary: Ask a question in plain language and get an answer written from your organization's pages, with links to the sources.
order: 110
keywords: [ai, ask, question, search docs, knowledge, chatbot, assistant, find answer]
permissions: [docs.ai.query, docs.spaces.manage]
mcp_tools: [docs_ai_ask, docs_pages_search, docs_ai_index_status, docs_ai_index_rebuild, docs_analytics_read]
related: [write-a-docs-page, share-a-docs-page]
---

**Ask the docs** answers questions like "How do we onboard a new client?" from the pages in Docs. Every answer cites
the pages it comes from, and only uses pages you are allowed to open.

## Before you start
- You need permission to ask the docs (`docs.ai.query`).
- Written answers need your organization's OpenAI key, connected by an admin in [Integrations](/admin/integrations). Without it you still get the best matching passages.

## Steps
1. Go to [Ask the docs](/docs/ask).
2. Type your question.
3. Optionally limit it to one space with the space menu (default **All spaces**).
4. Click **Ask**.
5. Read the answer. The numbers in the text link to the cited pages, and the **Sources** list shows them all.

## Good to know
- Pages are found by meaning, not by exact words: "When do we drop a lead?" finds a page that says "close the deal as lost". This needs the OpenAI key (embeddings). Without it, the docs fall back to matching your words.
- Pages are indexed when they are saved, and new or missed pages are picked up in the background within a few minutes.
- Pages restricted to other people are never used in your answers.
- If nothing matches you see **No page answers this yet**. Try other words, or ask the topic owner to write it down.
- After a large import, someone who can manage spaces (`docs.spaces.manage`) can click **Rebuild index** so new pages are found.
- The AI assistant (**Ask AI**) answers questions about your docs the same way, and links the pages it used.
