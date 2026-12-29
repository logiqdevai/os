---
title: Add a chat widget to your website
summary: Connect a website widget or live chat channel, paste the snippet on your site, style it and set office hours.
order: 30
keywords: [widget, live chat, chat bubble, website chat, embed, snippet, office hours, offline message]
permissions: [support.inboxes.manage, support.ai.configure]
mcp_tools: [support_channels_automation_get, support_channels_office_hours_update]
related: [set-up-support-inboxes, let-the-ai-assistant-answer-customers, reply-to-support-conversations]
---

The website widget lets visitors start a conversation from any page of your site. Their messages arrive in your support inbox, and you answer them from [Inbox](/support).

## Before you start
- You need permission to manage support inboxes.
- Have an inbox ready. See [Set up support inboxes](/guide/support/set-up-support-inboxes).

## Connect the widget
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click **Connect channel**.
3. Set **Type** to **Website widget** (or **Live chat**), pick the **Inbox** and enter a **Name**.
4. Under **Allowed sites**, list the https origins where the widget may appear, separated by commas (for example `https://example.com`).
5. Click **Connect**.

## Put it on your website
1. On the channel card, click **Copy snippet**.
2. Paste the snippet on your website just before `</body>`.
3. Click **Test page** to try the widget before your visitors do.

## Change how it looks
1. Click **Appearance** on the channel card.
2. Set the **Title**, **Welcome message**, **Brand colour** and **Position** (**Bottom right** or **Bottom left**).
3. Turn on **Ask for an email** if visitors must leave an email before their first message.
4. Click **Done**. Changes are saved as you edit and show on the visitor's next page load.

## Set office hours
1. Click **Office hours** on the channel card.
2. Turn on **Use office hours**. When it is off, the chat is always online.
3. Use **Same as organization hours**, or set the hours for each day yourself, plus the **Time zone** and an **Offline message**.
4. Click **Done**.

The badge on the card shows **Always online**, **Open now** or **Closed now**.

## Good to know
- Outside office hours the chat shows a "we'll reply by email" form, and the visitor must leave an email. Replies then go out by email when the inbox also has an email channel.
- Click **Edit** on the card to rename the channel or move it to another inbox.
- **Rotate key** gives the widget a new key. Update the snippet on your site afterwards.
- If **Allowed sites** is empty, the widget works on any site.
- The **AI answers** button on the card lets the AI assistant answer visitors. See [Let the AI assistant answer customers](/guide/support/let-the-ai-assistant-answer-customers).
