---
title: Reply to support conversations
summary: Work through the support inbox, reply or add internal notes, assign, snooze and resolve conversations.
order: 40
keywords: [inbox, conversation, reply, answer customer, internal note, assign, snooze, resolve, reopen, summary, cc, copy, merge conversations, duplicate conversation]
permissions: [support.conversations.read, support.conversations.reply, support.conversations.assign, support.conversations.update, support.conversations.close]
mcp_tools: [support_conversations_read, support_conversations_get, support_conversations_reply, support_conversations_assign, support_conversations_update, support_conversations_merge, support_conversations_close, support_conversations_counts, support_conversations_snooze, support_conversations_set_pending, support_conversations_reopen, support_conversations_participants_add, support_conversations_participants_remove, support_ai_suggest_reply, support_ai_summarize, support_canned_responses_render]
related: [use-saved-replies, create-and-manage-support-tickets, let-the-ai-assistant-answer-customers, create-tickets-and-tasks-from-messages]
---

The support inbox collects every customer conversation from your channels: email, the website widget and the client portal. It updates live, so new messages and changes from your colleagues show up without a reload.

## Before you start
- You need permission to view support conversations. To answer, you also need permission to reply.
- Assigning needs the assign permission, snoozing needs permission to update conversations, and resolving needs permission to close them.

## Find a conversation
1. Open [Inbox](/support).
2. Pick a view at the top of the list: **Assigned to me**, **Unassigned**, **Mentions** or **All conversations**. Each view shows how many conversations it holds. The inbox opens on **Unassigned** when conversations are waiting there for someone to pick them up, otherwise on **Assigned to me**.
3. Use the status tabs (**Open**, **Snoozed**, **Resolved**, **All**) and the **Search conversations…** box to narrow the list.
4. Click a conversation to open it. Unread conversations have a blue dot. The red badge on **Support** in the rail counts the open and pending conversations you have not read yet.

## Reply or add a note
1. In the composer at the bottom, keep **Reply** selected to answer the customer, or switch to **Internal note** for a message only your team sees.
2. Write your text. Insert a saved reply with **Saved replies**, or type its shortcut (for example `/refund`) and press **Tab**.
3. Click **Send** (or **Add note** for a note), or press **Ctrl+Enter** (**⌘+Enter** on Mac).
4. To answer and close in one go, open the arrow next to **Send** and choose **Send and resolve**.

## Assign, snooze and resolve
- **Assign** — click the assignee button in the header and pick a colleague, or **Unassigned**.
- **Snooze** — click the clock button and choose **1 hour**, **4 hours**, **Tomorrow 9:00** or **Next Monday 9:00**. Click **Unsnooze** to bring it back early.
- **Resolve** — click **Resolve** when the issue is done. Click **Reopen** to open it again.

## The details panel
On wide screens the details panel is on the right. On smaller screens, open it with the panel button in the header. It shows:
- **Customer** — name, email, company and the channel and inbox the conversation came from.
- **Cc** — for email conversations: the people copied on every reply. See [People copied on email replies](#people-copied-on-email-replies).
- **Project** — the project and client of the inbox, when the inbox serves one project.
- **From the app** — for website widget chats from a logged-in user: the app's user id, **Verified** or **Unverified**, and the details the app sent.
- **Tickets** — linked tickets with their SLA state. Click **Ticket** (the button with a plus) to create a ticket from this conversation.
- **Tasks** — tasks created from this conversation, with their status. Shown when there are any.
- **Summary** — click **Summarize** for an AI summary of the thread (needs an AI provider and permission to use support AI).
- **Satisfaction** — the customer's rating, if they gave one.
- **Previous conversations** with the same customer.

## People copied on email replies
When a customer writes to your support address and copies colleagues (**Cc**), or sends to several people at once, those people are kept on the conversation. Your replies go to the customer and copy all of them, so a reply-all from any of them joins the same conversation. If someone new joins the thread and writes in, they are added too.

To change the list, open the details panel and use **Cc**: type an address and press **Enter** to add it, or remove one with its delete button. You need permission to update conversations. Your own support addresses are never copied.

## Same customer, several conversations
Each new email thread opens its own conversation, so a customer who writes again with a new subject gets a second one. A client company has one chat in the client portal, which everyone from that company writes in.

In the conversation list, a customer's conversations on the same page are grouped under the newest one. Click **N more from …** under it to show the others.

When the same customer has other open, pending or snoozed conversations, a notice above the messages lists them.
1. Click a subject to open that conversation.
2. Or click **Merge here** to move its messages and tickets into the conversation you are in. Confirm with **Merge**. The other conversation is resolved and points here. This can't be undone.

Merging needs permission to update conversations.

## Good to know
- To turn one message into a ticket or task with an AI draft, use the **…** button on the message. See [Create tickets and tasks from messages](/guide/support/create-tickets-and-tasks-from-messages).
- If a conversation was merged, a notice links to the conversation that replaced it. Reply there.
- The conversation updates live: new customer messages, including replies from the client portal, appear without refreshing.
- The inbox's automatic reply shows the inbox name as the sender with an **Automatic reply** label; AI answers show the AI assistant.
- When the AI assistant is answering a conversation, a banner says so. Click **Take over**, or just reply yourself, to take over from it.
