---
title: Send a one-off email or SMS
summary: Send a single email or SMS to one person from the Message log, with or without a template, and see its delivery status.
order: 10
keywords: [send email, send sms, text message, one-off message, single email, compose, message log, delivery status]
permissions: [communications.messages.send, communications.messages.read, communications.messages.archive]
mcp_tools: [communications_messages_send, communications_messages_read, communications_messages_get, communications_messages_send_draft, communications_messages_resend, communications_messages_cancel, communications_messages_archive, communications_messages_restore]
related: [create-an-email-or-sms-template, reply-to-customer-email-threads, set-up-email-and-sms-senders]
---

Use a one-off message when you want to email or text one person, not a whole audience. Every message is logged with its delivery status.

## Before you start
- You need permission to send messages.
- Your organization must have an email provider (and Twilio for SMS) connected in [Integrations](/admin/integrations). See [Set up email and SMS senders](/guide/campaigns/set-up-email-and-sms-senders).

## Steps
1. Go to [Message log](/campaigns/messages) and click **New message**.
2. Pick the **Channel**: **Email** or **SMS**.
3. Pick the **Type**: **Customer** or **Transactional**.
4. Enter who it goes **To** and, optionally, their **Name**.
5. Optionally pick a **Template** to start from, and a **From** sender (or keep **Default sender**).
6. Write the subject and message. You can use variables such as `{{first_name}}`.
7. Click **Send**.

## Follow up
- The message appears in [Message log](/campaigns/messages) with its status. Filter by channel, kind and status, or search by recipient or subject.
- Open a message to see its delivery details. Click **Archive** on the message page to hide it from the log; pick **Archived** in the log's filter to find it again and click **Restore** to bring it back.
- Replies and follow-ups with the same contact are grouped on [Threads](/campaigns/threads).

## Good to know
- Addresses on the suppression list are skipped. See [Manage unsubscribes, consent and topics](/guide/campaigns/manage-unsubscribes-consent-and-topics).
- The message log also shows campaign sends and transactional emails the platform sends for you.
