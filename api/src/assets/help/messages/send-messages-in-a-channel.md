---
title: Send messages in a channel
summary: Write messages, @mention people, add emoji, files, snippets, shared records (projects, tasks, CRM, tickets, invoices, docs and more) and audio or video clips, dictate, react, and edit or delete your messages.
order: 30
keywords: [send message, post, chat, mention, at mention, @channel, @here, emoji, reaction, attach file, upload, snippet, code snippet, edit snippet, share doc, share page, share checklist, share form, share poll, poll, create poll, vote in chat, docs card, share record, share project, share task, share customer, share contact, share deal, share ticket, share invoice, share proposal, share contract, record card, audio clip, voice message, video clip, record, dictate, dictation, speech to text, edit message, delete message]
permissions: [messaging.messages.read, messaging.messages.post, projects.projects.read, tasks.tasks.read, crm.companies.read, crm.contacts.read, crm.deals.read, support.tickets.read, finance.invoices.read, proposals.proposals.read, contracts.contracts.read, docs.pages.read, docs.forms.read]
mcp_tools: [messaging_messages_post, messaging_messages_list, messaging_messages_edit, messaging_messages_react, messaging_messages_delete, messaging_drafts_list, messaging_drafts_get, messaging_drafts_save, messaging_drafts_delete, messaging_attachments_url, messaging_messages_get]
related: [reply-in-a-thread, send-a-direct-message, find-mentions-saved-messages-and-search, schedule-forward-and-self-destructing-messages]
---

Messages in channels and direct messages appear for everyone in the conversation right away.

## Before you start
- You need permission to read messages, and permission to post messages to write.
- Some channels only let certain members post, and archived channels are read-only. The composer tells you when you can't post.

## Send a message
1. Open a channel or direct message in [Messages](/messages).
2. Type in the composer at the bottom.
3. Press **Enter** to send. Press **Shift+Enter** for a new line.

Your unfinished text is saved as a draft while you type. The draft is stored with your account, so it is there when you open the conversation on another device. Sending the message clears it.

## Mention people
- Type `@`, or click the **Mention someone** button (@), which types it for you. A list opens above the message box.
- Keep typing to narrow the list, use the arrow keys to move, and press **Enter** or **Tab** to pick. **Esc** closes the list.
- People in this conversation come first, then `@channel` and `@here`, then other people in your organization marked **Not in channel**. You can mention them, but they are not notified until they are added to the conversation.
- Use `@channel` to notify everyone in the conversation, or `@here` to notify everyone who is online. Your organization can limit who may use these.

People you mention find the message under [Mentions](/messages/mentions).

## Add emoji and files
- Click **Add emoji** to insert an emoji.
- Click **+** and choose **Upload from your computer** (or press **Ctrl+O**), drag files onto the composer, or paste them. You can add up to 10 files to one message. Shared files also appear on the channel's **Files** tab.

## Share a text snippet
Use a snippet for code, logs or any longer text you want to keep formatted.
1. Click **+** and choose **Text snippet**, or press **Ctrl+Shift+Enter** in the message box.
2. Optionally enter a **Title**. Leave **Type** on **Auto Detect Type**, or pick a language.
3. Paste or type the **Content**. Tick **Wrap** to wrap long lines.
4. Optionally add a message.
5. With **Share this file** ticked, pick the conversation and click **Create Snippet**. It is posted right away. Untick it to add the snippet to the message you are writing instead, so you can send it later.

The content is coloured for the chosen language while you type, and **Auto Detect Type** picks the language for you. Snippets show in the conversation with line numbers and the same colours. Snippets longer than 15 lines start collapsed: click **Show more lines** to expand and **Collapse** to fold them again. You can also download them.

To change a snippet you sent, click **Edit snippet** (the pencil) in its header. The same editor opens with the title, type and content. Change them and click **Save changes**. The message shows "(edited)" and everyone sees the new content. The same rules apply as for editing a message, so you can only change your own snippets, within the edit time your admins allow. The previous file is kept.

Encrypted conversations other than the one you are in are not offered, because the snippet would have to be encrypted for them.

## Share a record
You can share records from across the workspace as cards: projects, tasks, customers, contacts, deals, tickets,
invoices, proposals, contracts, Docs pages, checklists, forms and polls.

1. Click **+** and point to **Share a record**. The records are grouped by area:
   - **Work**: Project, Task
   - **CRM**: Customer, Contact, Deal
   - **Support**: Ticket
   - **Finance**: Invoice, Proposal, Contract
   - **Docs**: Doc, Checklist, Form, Poll
2. Choose a type. Use the tabs to switch to another type of the same area (for example **Customers**, **Contacts** and
   **Deals**), and type to search. Only records you can open are listed.
3. Click one to add it to the message. Add more the same way (up to 10), or remove one with the **×** on its chip.
4. Write a message if you like, and send. A shared record can be sent without any text.

Each shared record shows as a card with its type. Point to a card to see its basic details in a popover, such as the
status, task key and assignees, the customer and amount of a deal or invoice, or the ticket reference and priority. The
details load only when you point to the card, and after that the card shows the title too. Click the card, or **Open**
in the popover, to go to the record. An open form also has a **Fill in** button in the popover.

A shared poll shows as the full poll instead of a card: everyone votes right in the message and sees the results update
live, as on the poll's own page.

Everyone opens shared records with their own access. Someone who can't see the record gets a popover that says so,
without its title. In end-to-end encrypted conversations the shared records are encrypted with the message. Forwarding a message
forwards its shared records too.

The menu only shows the types you can read. Each needs that area's read permission: projects (`projects.projects.read`),
tasks (`tasks.tasks.read`), customers (`crm.companies.read`), contacts (`crm.contacts.read`), deals (`crm.deals.read`),
tickets (`support.tickets.read`), invoices (`finance.invoices.read`), proposals (`proposals.proposals.read`), contracts
(`contracts.contracts.read`), docs and checklists (`docs.pages.read`), forms (`docs.forms.read`) and polls (`docs.polls.read`).

## Create a poll in the conversation
1. Click **+** and choose **Poll**.
2. Type the question, fill in the options and choose the settings (see [Create a poll and vote](/guide/docs/create-a-poll)).
3. Click **Create and share**. The poll is posted as its own message right away, and anything you were writing stays in the box.

People vote in the message. The poll is also listed in Docs → [Polls](/docs/polls), where you can close, edit or export it.
In an end-to-end encrypted conversation the poll itself is stored in Docs and is not encrypted; the dialog says so.
**Poll** needs `docs.polls.create` and `docs.polls.read`; voting needs `docs.polls.vote`.

## Record an audio or video clip
1. Click the camera button to record a video clip, or the microphone button to record an audio clip. Your browser asks for access the first time.
2. Click **Start recording**, then **Stop**. A clip can be up to 5 minutes long.
3. Play it back. Click **Record again** to start over, or **Add to message**, then send the message.

Clips play right in the conversation. In an encrypted conversation they are encrypted like any other file.

## Dictate a message
Click the **Dictate** button (the sound wave) and speak. Your words are typed where your cursor is. Click it again to stop. Dictation uses your browser's speech recognition, so the button only shows in browsers that support it, such as Chrome, Edge and Safari.

## React, edit and delete
Hover a message to show its toolbar:
- Click a quick reaction or **Add reaction** to react with an emoji.
- In **More actions** (the **…** button), choose **Edit** to change your own message. Press **Enter** to save or **Esc** to cancel. Edited messages show "(edited)".
- Choose **Delete** to remove a message. Its thread replies stay visible.

## Good to know
- Whether you can edit or delete your own messages, and for how long, is set by your admins in [Settings](/messages/admin/settings).
- If a message fails to send, click **Retry** or **Dismiss** on it.
- To send later, forward a message, or make one disappear, see [Schedule, forward and set messages to disappear](/guide/messages/schedule-forward-and-self-destructing-messages).
