---
title: Connect Claude, ChatGPT or another AI agent (MCP)
summary: Add Logiqdev OS as a remote MCP server in your AI client, sign in, and let the agent work with your permissions.
order: 60
keywords: [mcp, model context protocol, claude, claude code, chatgpt, cursor, ai agent, connector, remote mcp, oauth, connect ai]
mcp_tools: [organizations_mcp_connections_list]
related: [manage-mcp-connections, choose-what-ai-agents-may-do, confirm-sensitive-agent-calls, use-the-guide-with-ai-agents, ask-the-ai-assistant]
---

AI assistants such as Claude, ChatGPT and Cursor can work in Logiqdev OS through the Model Context Protocol (MCP). The agent signs in as you and can only see and change what you can.

## Before you start
- An AI client that supports remote MCP servers with sign-in (OAuth).
- No API key is needed. The MCP connection does not accept API keys.

## Steps
1. In Logiqdev OS, open [MCP clients](/settings/mcp) (avatar, **Profile & security**, then **MCP clients**).
2. Under **Connect a client**, click **Copy MCP URL**.
3. In your AI client, add a remote MCP server (streamable HTTP) with that URL:
   - **Claude** (desktop or web): add a custom connector and paste the URL.
   - **Claude Code**: click **Copy Claude Code command** and run it in your terminal.
   - **ChatGPT**, **Cursor** and others: add a remote MCP server or connector and paste the URL.
4. The client opens a browser window. Sign in to Logiqdev OS if asked.
5. On the consent page, pick the **Organization** the agent may work in.
6. Read what it will be able to do and click **Allow access**. You are sent back to the client.

The agent can now use Logiqdev OS tools. Try "list my open tasks".

## What the agent can do
- It acts as you, with exactly your permissions in that organization, and only in modules your organization has turned on.
- Open the **Your tools** tab on the same page to see every tool you can call. Filter by **Read only**, **Makes changes** or **Sensitive**.
- Tools that change data are marked so your AI client asks you to confirm before they run, unless you set them to **Always allow** on the **Tool permissions** tab. Tools you set to **Never** are hidden from the client. Sensitive tools (such as sending, deleting or payments) always ask. See [Choose what AI agents may do](/guide/ai-and-integrations/choose-what-ai-agents-may-do).
- Your AI client decides how it asks you: it may still ask by its own settings (for example Claude's per-tool **Always allow** or ChatGPT's confirmations), even for tools you set to **Always allow** here.
- Every call is logged in [Agent & API activity](/admin/api-activity) and changes appear in the [Audit log](/admin/audit).

## Good to know
- To connect another organization, repeat the steps and pick the other organization.
- To stop an agent, disconnect it. See [Manage MCP connections](/guide/ai-and-integrations/manage-mcp-connections).
- Agents can also read this Guide through the same connection. See [Use the Guide with AI agents](/guide/ai-and-integrations/use-the-guide-with-ai-agents).
