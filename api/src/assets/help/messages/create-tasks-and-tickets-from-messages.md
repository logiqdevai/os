---
title: Create tasks and tickets from chat messages
summary: Turn a chat message into a task or a support ticket. The AI drafts the title, description and priority from the message and the conversation around it.
order: 55
keywords: [create task from message, create ticket from message, chat to task, message to ticket, ai task, ai ticket, action item]
permissions: [messaging.messages.read, tasks.tasks.create, support.tickets.create]
mcp_tools: [messaging_messages_draft_work_item, messaging_messages_create_work_item, messaging_messages_work_items]
related: [send-messages-in-a-channel, reply-in-a-thread, create-a-task, create-tickets-and-tasks-from-messages, connect-an-ai-provider]
---

When a chat message asks for work, turn it into a task for the delivery team or a support ticket, without retyping it.
The AI reads the message and the messages around it and drafts the item; you check it before it is created.

## Before you start
- You need permission to create tasks (**tasks.tasks.create**) or tickets (**support.tickets.create**), and to read the channel.
- The AI draft uses your organization's OpenAI or Anthropic connection. See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider). Without one, the message text is filled in for you to edit.

## Steps
1. Open a channel or direct message in [Messages](/messages).
2. Point at the message, click its **…** menu and pick **Create task with AI…** or **Create ticket with AI…**.
3. Check the draft. The dialog is the same form as a new task in Tasks or a new ticket in Support, with the AI's title, description and priority filled in. **Project** and **Team** start as the channel's project and team.
   - For a task you can also set the status, type, assignees, labels, due date and estimate.
   - For a ticket you can also set the type, category, inbox, assignee, customer and requester.
4. Click **Create task** or **Create ticket**. A link to the new item appears; click it to open it.

## Good to know
- The AI reads the message, up to 12 messages before it and up to 6 after it (in a thread, the thread's messages).
- The task or ticket description ends with a link back to the message. The task is linked to the message, and the ticket records it as its source.
- When you open the dialog again on the same message, it lists the tasks and tickets already created from it.
- **End-to-end encrypted messages are never sent to the AI or the server.** The menu shows **Create task…** / **Create ticket…** without "with AI", and the draft is filled in on your device from the message text. Note that the task or ticket you create is not encrypted.
- Creating is recorded in the audit log.
