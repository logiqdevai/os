---
title: Set organization notification settings
summary: Turn email, push and SMS on for the organization, pick senders, set digest timing, retries and how long notifications are kept.
order: 65
keywords: [notification settings, email sender, sms sender, push, digest time, retention, retries, channels, hide previews]
permissions: [notifications.settings.manage]
mcp_tools: [notifications_org_settings_get, notifications_org_settings_update]
related: [set-organization-notification-defaults, connect-email, connect-sms, turn-on-browser-push]
---

[Notification settings](/notifications/admin/settings) control the channels, senders and timing for the whole organization. Changes save automatically.

## Before you start
- You need permission to manage notification settings.
- Email and SMS need a connected provider. See [Connect email](/guide/ai-and-integrations/connect-email) and [Connect SMS with Twilio](/guide/ai-and-integrations/connect-sms).

## Steps
1. Go to [Notification settings](/notifications/admin/settings).
2. Under **Channels**:
   - **In-app** is always on.
   - Turn on **Email** and pick the **Email sender**. Otherwise the email connection's default from address is used.
   - Turn on **Push** for browser notifications. Members then enable it per browser.
   - Turn on **SMS** and pick the **SMS sender**.
3. Under **Defaults for members**, set the **Default level** and **Default digest**. They apply until a member changes their own preferences.
4. Under **Email digest**, choose the **Digest hour** and **Digest weekday** for daily and weekly digests.
5. Turn on **Hide previews** if emails should say "New notification" instead of showing the content.
6. Under **Delivery and retention**, set the **Max attempts** for failed emails, texts and pushes, and how many days to **Keep notifications**. Leave it empty to keep everything.

## Good to know
- If a channel is on but no provider is connected, deliveries are skipped with **No provider connected**.
- Mandatory notifications are kept even after the retention period.
