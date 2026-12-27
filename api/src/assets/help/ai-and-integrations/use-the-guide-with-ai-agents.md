---
title: Use the Guide with AI agents
summary: Let Claude, ChatGPT and other AI tools read this Guide through MCP, as an Agent Skill, or with llms.txt.
order: 90
keywords: [guide, help center, documentation, agent skill, skill.md, llms.txt, claude skill, ai docs, knowledge, help articles]
related: [connect-claude-or-chatgpt, ask-the-ai-assistant, get-help]
---

This Guide is public at [/guide](/guide), with categories and search. AI agents can read it too, so they can explain how Logiqdev OS works or follow the right steps when they act for you.

## Through MCP (connected agents)
If you connected an AI client through MCP, it can already search and read the Guide with the tools `help_articles_search` and `help_articles_get`. Every connected client has them (permission key `platform.help.read`). See [Connect Claude, ChatGPT or another AI agent](/guide/ai-and-integrations/connect-claude-or-chatgpt).

Try asking your agent: "Using the Logiqdev Guide, how do I invite a member with a role for one branch?"

## As an Agent Skill for Claude
Download the skill file from `/guide/skill.md` and add it to Claude as a skill. Claude then knows how Logiqdev OS is organized and where to find each task, even before it calls any tool.

## With llms.txt
For other AI tools, use `/guide/llms.txt`. It lists every article with a short description and link, in the format many AI tools read.

Every Guide page has its own llms.txt too: add `/llms.txt` to the page's address.
- An article, for example `/guide/proposals/create-a-proposal/llms.txt`, gives the article as plain Markdown with full links. Use **llms.txt** or **Copy llms.txt link** under the article title.
- A category, for example `/guide/proposals/llms.txt`, lists its articles.
- `/guide/llms-full.txt` is the whole Guide in one file.

## Good to know
- The Guide only explains how the product works. It never contains your organization's data.
- The in-app AI assistant uses the same Guide to answer questions. See [Ask the AI assistant](/guide/getting-started/ask-the-ai-assistant).
