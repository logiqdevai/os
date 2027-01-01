---
title: Find out why someone did or didn't get a notification
summary: Use the delivery log to trace every event, delivery attempt and digest, and retry failed emails.
order: 90
keywords: [delivery log, email not received, notification missing, failed email, bounce, retry, troubleshooting, skipped notification]
permissions: [notifications.audit.read, notifications.deliveries.retry]
mcp_tools: [notifications_audit_read, notifications_deliveries_retry, notifications_deliveries_get, notifications_events_list, notifications_digest_log_list]
related: [create-notification-delivery-rules, set-organization-notification-settings, connect-email]
---

The [Delivery log](/notifications/admin/log) answers "why did (or didn't) someone get this?". It shows every event, every channel attempt and every digest.

## Before you start
You need permission to read the notification delivery log. It shows addresses and content, so viewing it is recorded. To retry, you need permission to retry deliveries.

## Steps
1. Go to [Delivery log](/notifications/admin/log).
2. Pick a tab: **Deliveries**, **Events** or **Digests**.
3. On **Deliveries**, filter by status (for example **Failed** or **Skipped**) and by skip reason.
4. Click a delivery to see its **Timeline**, the **Recipient**, **Channel**, **Destination**, **Attempts**, **Provider** and the **Rendered content**.

## Common skip reasons
- **Turned off by the recipient** or **Filtered by level** - the person's own preferences.
- **Quiet hours** - it waits until their quiet hours end.
- **No provider connected** - no email or SMS connection is set up. See [Connect email](/guide/ai-and-integrations/connect-email).
- **No address** or **No device** - no email, phone or push device for that person.
- **Duplicate**, **Coalesced** or **Throttled** - a delivery rule or the built-in protection stopped it.
- **No access** - the person can no longer see the record.

## Retry a failed email
Open the delivery and click **Retry now**, then **Retry**. A new email is sent through your organization's email connection.

## Good to know
- If a recipient turned previews off, the content is hidden here too.
