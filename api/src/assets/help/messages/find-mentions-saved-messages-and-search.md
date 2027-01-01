---
title: Find mentions, saved messages and search
summary: See where you were mentioned, save messages for later, and search one conversation or all of them with filters.
order: 60
keywords: [mentions, at me, saved messages, bookmark, search messages, find message, later, search in channel, search filters, from, has link, exact phrase]
permissions: [messaging.messages.read]
mcp_tools: [messaging_mentions_list, messaging_messages_search, messaging_mentions_mark_read, messaging_saved_list, messaging_messages_save, messaging_messages_unsave, messaging_messages_get]
related: [send-messages-in-a-channel, reply-in-a-thread, pin-important-messages, use-end-to-end-encrypted-messages]
---

Three pages in the Messages sidebar help you find things again.

## Before you start
- You need permission to read messages.

## Mentions
1. Open [Mentions](/messages/mentions). It lists the messages where someone @mentioned you.
2. Click a message to jump to it.
3. Click **Mark all read** to clear them.

## Saved messages
1. Hover a message and click **Save** (the bookmark button).
2. Find it later on [Saved](/messages/saved).
3. To remove it, click the bookmark again (**Remove from saved**).

Saved messages are personal. Nobody else sees what you saved.

## Search one conversation
1. Open the conversation and click the **search** button in its header, or press **Ctrl+F** (**⌘F** on a Mac).
2. The box starts with **in:** and the conversation's name. Type what you're looking for. Matching messages appear as you type.
3. Narrow it with the quick filters: **From me**, **Includes me** (messages that mention you), **Has a link** or **Threads only**.
4. Click a message to jump to it. It's highlighted in the conversation (or in its thread).
5. Press **Enter** to see every result on the search page.

To search all conversations instead, click the **x** on the **in:** tag, or turn off **In this channel**.

## Search all messages
1. Open [Search](/messages/search).
2. Type at least two characters, or just pick a filter.
3. Use the filters under the box:
   - **From**: one or more people.
   - **In**: one or more channels or direct messages.
   - **Includes me**, **Has a link**, **Threads only**.
   - The date button: today, yesterday, last 7 or 30 days, or any range.
   - **More**: has a file, has a reaction, pinned, has a shared record, saved by me, and channels only or direct messages only.
4. Change the order with **Newest first** or **Oldest first**. **Reset** clears everything.
5. Click a result to open the message in its conversation.

The filters are in the page address, so you can bookmark a search or send it to a teammate. They only see results they're allowed to read.

## Search tips
Type these in the search box (click **?** next to the box to see them):

| Type | Finds |
| --- | --- |
| `"exact phrase"` | Messages with these words in this order |
| `-word` | Leaves out messages with this word |
| `from:@name` | Messages a person sent (`from:me` for yours) |
| `in:#channel` | Messages in a channel (`in:dms` for all direct messages) |
| `mentions:@name` | Messages that mention a person |
| `has:link`, `has:file`, `has:reaction`, `has:pin`, `has:record` | Messages with a link, file, reaction, pin or shared record |
| `is:thread`, `is:saved` | Thread messages, or messages you saved |
| `before:2026-12-01`, `after:`, `on:` | Messages by date |
| `during:today` | Also `yesterday`, `week` and `month` |

Press **Enter** to turn what you typed into filters. Words also match inside longer words and file names: `invoice` finds `invoice-2026.pdf`.

Only channels and direct messages you can read are searched.
- End-to-end encrypted messages never appear on the search page: the server can't read them. Search inside the conversation instead. Your browser searches the encrypted messages it has already loaded and decrypted (scroll up to load older ones). See [Use end-to-end encrypted messages](/guide/messages/use-end-to-end-encrypted-messages).
