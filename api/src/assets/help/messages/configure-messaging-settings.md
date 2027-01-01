---
title: Configure messaging settings
summary: Set organization-wide rules for team messages: editing and deleting, @channel, read receipts, calls, files and guests.
order: 110
keywords: [messaging settings, edit window, delete window, read receipts, @channel permission, calls on off, blocked file types, guests]
permissions: [messaging.settings.manage, messaging.audit.read]
mcp_tools: [messaging_settings_manage, messaging_settings_get, messaging_guests_list, messaging_guests_update, messaging_guests_remove, messaging_invitations_revoke, messaging_integrations_list, messaging_integrations_update, messaging_integrations_test, messaging_integrations_disconnect]
related: [start-a-huddle-or-call, send-messages-in-a-channel, report-and-moderate-messages]
---

Messaging settings apply to the whole organization. Every change is logged.

## Before you start
- You need permission to manage messaging settings. Without it you can view the settings but not change them.

## Steps
1. Go to [Settings](/messages/admin/settings) in the **Admin** section of the Messages sidebar.
2. Adjust the sections you need:
   - **Messages** — **People can delete their own messages**, **Delete window (minutes)**, **Show “This message was deleted”**, **Edit window (minutes)**, **Keep edit history**, **Admins can delete any message**, **Who can use @channel / @here**, **Who can post announcements**, read receipts in direct and group messages, and **Message text in notification previews**.
   - **Calls** — turn **Huddles and calls** on or off and pick a **Meeting provider**.
   - **Files** — **Largest file in a message (MB)** and **Blocked file types** (for example `exe, bat`).
   - **Guests & privacy** — **External participants**, **Guest accounts**, **Guest access expires after (days)** and **Admins may read private conversations**.

## Good to know
- An empty edit or delete window means "any time".
- If you allow admins to read private conversations, announce it to employees first. Every access is audited.
- See everyone outside your organization who has access on [Guests & external](/messages/admin/guests).
