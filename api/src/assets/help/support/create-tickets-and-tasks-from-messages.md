---
title: Create tickets and tasks from messages
summary: Turn any message in a support conversation into a ticket or a task with an AI draft, or let the AI spot and propose (or create) them from incoming customer messages.
order: 45
keywords: [create ticket from message, create task from message, ai ticket, ai task, detect tasks, auto create ticket, typesafe, jev, work detection, action items, propose ticket]
permissions: [support.ai.use, support.tickets.create, tasks.tasks.create, support.ai.configure]
mcp_tools: [support_conversations_draft_work_item, support_conversations_create_ticket_from_message, support_conversations_create_task_from_message, support_conversations_tasks_list, support_channels_work_detection_update, support_ai_suggestions_accept, support_ai_suggestions_reject]
related: [reply-to-support-conversations, convert-a-ticket-to-a-task, let-the-ai-assistant-answer-customers, connect-an-ai-provider, create-and-manage-support-tickets]
---

Any message in a conversation, the customer's or your team's, can become a ticket (a problem to track until it is solved) or a task (work for your delivery team). The AI drafts the title, description and priority from that message and the messages around it, and you edit before creating. You can also let the AI check every incoming customer message by itself.

## Before you start
- Creating with AI needs the AI permission (**support.ai.use**) plus permission to create tickets (**support.tickets.create**) or tasks (**tasks.tasks.create**).
- The AI drafts with your organization's OpenAI or Anthropic connection. See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider). Without one you can still create the item: the message itself is filled in for you to edit.

## Create a ticket or task from a message
1. Open a conversation in the [Inbox](/support).
2. Point at a message and click its **…** button (next to the time; always shown on phones).
3. Pick **Create ticket** or **Create task**. The AI reads the message, up to 12 messages before it and up to 6 after it, including internal notes.
4. Check the draft. The dialog is the same form as a new task in Tasks or a new ticket in Support, with the AI's title, description and priority filled in. **Project** starts as the inbox's project.
   - For a task you can also set the team, status, type, assignees, labels, due date and estimate.
   - For a ticket you can also set the type, category, inbox and assignee. The requester and customer come from the conversation.
5. Click **Create ticket** or **Create task**.

The conversation shows a line such as "Created ticket SUP-12 from a message". A ticket is linked to the conversation and the message. A task is linked to the conversation, appears under **Tasks** in the conversation's details panel, and its description links back to the conversation.

## Let the AI spot tickets and tasks
Each channel decides what happens with incoming customer messages.

1. Go to [Inboxes & channels](/support/channels) and open a channel.
2. Under **Automation**, click **Tickets & tasks**.
3. Pick a mode:
   - **Off (manual button only)**: nothing happens by itself. The **…** button on messages still works.
   - **AI proposes, a person accepts**: when a customer message needs a ticket or a task, a proposal appears above the reply box (and in [AI review](/support/ai-review)). Click **Review** to edit it and create it, or **Reject**.
   - **AI creates them automatically**: the ticket or task is created at once and noted in the conversation. Tasks are still only proposed while the support settings require approval for AI-created tasks (on by default), and anything below the organization's automatic-classification threshold is proposed instead of created. Both are support AI settings (`ai_require_task_approval`, `ai_auto_classify_threshold`).
4. Choose what it may detect (**Tickets**, **Tasks** or both), the **Minimum confidence** (below it nothing happens, default 70%) and the **Team for tasks**.

Changes save as you edit. Changing this needs the AI settings permission (**support.ai.configure**).

## Which AI checks the messages?
- With a **TypeSafe** connection, each message is checked by TypeSafe's Jev model: fast and very low cost. The title and description then come from the low-cost model of your OpenAI or Anthropic connection. See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider).
- Without TypeSafe, the low-cost model of your OpenAI or Anthropic connection (`gpt-6-luna` or `claude-haiku-5-5`) does both. If your provider no longer offers that model, the connection's own default model is used instead.
- The dialog shows which one is in use. With no AI connected, nothing is detected.

## Good to know
- Only customer messages are checked automatically, once each, with the earlier messages for context. Internal notes are never sent for automatic checks.
- While a proposal is waiting in a conversation, no second one is made there.
- A conversation that already has a ticket gets no second ticket from the AI. Tasks are still proposed.
- Accepted, edited and rejected proposals are kept in [AI review](/support/ai-review) under their status, so you can see how accurate the AI is.
- To turn an existing ticket into a task instead, see [Convert a ticket to a task](/guide/support/convert-a-ticket-to-a-task).
