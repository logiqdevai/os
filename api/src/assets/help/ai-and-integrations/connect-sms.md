---
title: Connect SMS with Twilio
summary: Connect your Twilio account to send text messages for notifications and campaigns.
order: 30
keywords: [sms, text message, twilio, phone, mobile, messaging service, sender number]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [connect-email, manage-an-integration, set-organization-notification-settings]
---

Text messages (SMS) are sent through your organization's own Twilio account.

## Before you start
- You need permission to manage integrations.
- In the Twilio console, find your **Account SID** (starts with `AC`) and **Auth token**, and a sender number or messaging service.

## Steps
1. Go to [Integrations](/admin/integrations), pick the **SMS** tab, and click **Connect** on **Twilio**.
2. Enter a **Name**, the **Account SID** and the **Auth token**.
3. Enter either a **Messaging service SID** or a **From number**, for example `+30…`.
4. Leave **Use as the default SMS connection** as it is (your first SMS connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**.
5. Open the new connection and copy the **Webhook URL**. Paste it in the Twilio dashboard so delivery status comes back to Logiqdev OS.

## Good to know
- To send notifications by SMS, also turn SMS on in [Notification settings](/notifications/admin/settings). Members then choose it in their own preferences and add their mobile number to their profile.
- Twilio charges your account for each message.
