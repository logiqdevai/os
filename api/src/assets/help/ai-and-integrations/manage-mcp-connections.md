---
title: Manage MCP connections
summary: See which AI clients are connected, when they were last used, and disconnect them - your own or everyone's.
order: 70
keywords: [mcp, disconnect, revoke ai, connected apps, ai clients, claude connection, chatgpt connection, oauth grant, remove agent]
permissions: [organizations.mcp_connections.read, organizations.mcp_connections.manage]
mcp_tools: [organizations_mcp_connections_list, organizations_mcp_connections_revoke, organizations_mcp_server_get]
related: [connect-claude-or-chatgpt, choose-what-ai-agents-may-do, review-agent-and-api-activity, offboard-or-remove-a-member]
---

Each AI client you connect through MCP is listed with when it was connected and last used. Disconnect any client you no longer use.

## Your own connections
1. Open [MCP clients](/settings/mcp) (avatar, **Profile & security**, then **MCP clients**).
2. On the **Connections** tab, find the client. Search by client name or filter by **Connected** or **Disconnected**.
3. Click **Disconnect** and confirm.

The client stops working in this organization at once. Connect it again from the client to use it again.

On the **Tool permissions** tab, choose which actions your clients may run without asking, and which they may never use. See [Choose what AI agents may do](/guide/ai-and-integrations/choose-what-ai-agents-may-do).

## Everyone's connections (administrators)
You need permission to view MCP connections to see everyone's, and permission to manage them to disconnect other members' clients.

1. Go to [MCP](/admin/mcp) in the Admin panel under **Developers**.
2. Set **Whose connections** to **Everyone** or **Only mine**.
3. Click **Disconnect** next to a client to cut it off. The member can connect it again from the client, as long as they still have access.

Click **MCP activity** to see the calls these clients made, and **Tool permissions** to set which actions any AI agent may run (you need permission to manage MCP tool permissions).

## Good to know
- Offboarding or removing a member also ends what their AI clients can do, because clients act with the member's own access.
- A client connected to several organizations is listed once in each of them. Disconnecting it in one organization ends its access there only; it keeps working in the others.
- Connection details such as **Authentication**, **Access token** lifetime and the MCP URL are shown under **Connect a client**.
