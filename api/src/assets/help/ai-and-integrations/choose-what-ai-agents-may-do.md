---
title: Choose what AI agents may do
summary: Set each action to Always allow, Ask or Never for all your AI agents - Claude, ChatGPT and other MCP clients and the AI assistant - and set rules for everyone as an admin.
order: 65
keywords: [tool permissions, allow all, block all, bulk, mcp permissions, always allow, auto approve, stop asking, never, block action, block tool, ai approvals, agent permissions, assistant permissions, workspace policy, claude permissions, chatgpt permissions]
permissions: [organizations.mcp_tools.manage]
related: [connect-claude-or-chatgpt, manage-mcp-connections, ask-the-ai-assistant, confirm-sensitive-agent-calls, review-agent-and-api-activity]
---

AI agents that work in Logiqdev OS for you - the AI assistant (**Ask AI**) and every client you connect through MCP, such as Claude, ChatGPT or Cursor - ask before an action that changes data. You can let them run the actions you trust without asking, or stop them from using some actions at all. Administrators can set rules for the whole organization on top of that.

## The three choices
Each action has three icons on the right: a check mark (**Always allow**), a hand (**Ask**) and a crossed circle (**Never**). The highlighted one is the current choice; point at an icon to see its name.

- **Always allow**: the action runs at once. In the assistant, the card shows **Allowed automatically**. MCP clients are told they do not need to ask you.
- **Ask** (the default): you confirm first. The assistant shows a card with **Approve** and **Cancel**; MCP clients are told to ask you before they run it.
- **Never**: your agents do not see the action and cannot run it. They tell you instead.

Looking things up (lists, records, reports) never needs approval and has no setting.

## Set your own choices
Your choices apply to all your agents in this organization at once: the assistant and every MCP client you connected. There is one choice per action, not one per client.

1. Open [MCP clients](/settings/mcp) (avatar, **Profile & security**, then **MCP clients**) and click the **Tool permissions** tab. Or open **Ask AI** (the sparkles icon in the top bar), open the **⋯** menu at the top of the panel and click **Tool permissions**.
2. Find the action: the list is grouped by module, and you can search or filter by choice.
3. Click **Always allow**, **Ask** or **Never** next to it. Actions you never changed show **Uses default** (Ask). It applies at once, also to clients already connected and chats already open.

To set many actions at once, use the icons in the **All actions** row at the top (every action in the list) or in a module's header (only that module's actions). While you search or filter, they apply only to the actions listed. Sensitive actions and actions your organization locked keep the strictest choice they need: allowing all of them leaves those on **Ask**.

You can also click **Always allow** on an approval card in the assistant. It approves this action and stops asking for it from now on, in all your agents.

## Set rules for everyone (administrators)
You need permission to manage MCP tool permissions (Owner and Admin have it).

1. Go to [MCP tool permissions](/admin/mcp/tool-permissions) in Admin (under **Developers**), or click **Tool permissions** on the [MCP](/admin/mcp) page.
2. For each action, click one of the icons (a group icon for **Members choose**, a hand for **Always ask**, a crossed circle for **Never**):
   - **Members choose**: no rule. Each member picks for their own agents. Service accounts and API keys ask only for sensitive actions.
   - **Always ask**: every run is confirmed first. Members cannot pick **Always allow**, and calls from service accounts and API keys wait in [Agent & API activity](/admin/api-activity) until someone confirms them.
   - **Never**: no AI agent can run the action - no member's agent, no service account, no API key. Workflow steps that run it with **Run any tool** fail too.
3. Use the search and the filter to find actions. Each row shows how many members allow the action without asking.
4. To set many actions at once, use the icons in the **All actions** row (every listed action) or in a module's header (that module only).

## Good to know
- The strictest choice wins: if the organization says **Always ask** or **Never**, a member's own **Always allow** does not apply. In **Tool permissions** such actions show a lock and the reason.
- Sensitive actions (marked **Sensitive**, for example deletes, sending and payments) always ask. They can never be set to **Always allow**.
- MCP clients decide how to ask you. Logiqdev OS tells them which actions need your confirmation, but a client such as Claude or ChatGPT may still ask you by its own settings, even for actions you set to **Always allow**. **Never** is always enforced: the action is hidden and refused.
- Your own choices cover only your AI agents. Service accounts and API keys follow the organization's rules only. Doing the same thing yourself in the app is not affected.
- These settings can only be changed in the app. AI agents cannot change them, so an AI cannot give itself more freedom.
- Every change is recorded in the [Audit log](/admin/audit) as an MCP tool permission change, with the old and new choice. Actions that ran without asking because of **Always allow** are recorded too, and every call appears in [Agent & API activity](/admin/api-activity).
- Agents still act only with your own permissions. **Always allow** never lets them do something you could not do yourself.
