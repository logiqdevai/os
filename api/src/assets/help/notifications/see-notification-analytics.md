---
title: See notification analytics
summary: Check how many notifications go out, how many are read, how each channel delivers and why sends were skipped.
order: 75
keywords: [notification stats, read rate, open rate, click rate, delivery rate, email bounces, notification report, noisy notifications, too many notifications]
permissions: [notifications.analytics.read]
mcp_tools: [notifications_analytics_read]
related: [check-the-notification-delivery-log, set-organization-notification-defaults, create-notification-delivery-rules]
---

Analytics show whether notifications reach people and get read, so you can find noisy events and channels that fail.
They show counts and rates only, never message content or who received what.

## Before you start
You need permission to view notification analytics. Owners have it; give it to other roles in **Roles**.

## Steps
1. Open [Analytics](/notifications/admin/analytics) under **Administration** in Notifications.
2. Choose the period: **Last 7 days**, **Last 30 days** or **Last 90 days**. Pick a module to see only its notifications.
3. Read the tiles at the top:
   - **Notifications**: how many were created, and how many people they reached.
   - **Read rate**: the share read in the app.
   - **Time to read**: the median time from sending to reading in the app.
   - **Acted on**: how many were answered with an action button, such as approve or reply.
4. **Per day** charts the notifications sent and read each day. Hover over a day to see its numbers.
5. **Channels** shows, for in-app, email, push and SMS, how many were planned, sent, failed, skipped or held for a digest, with the delivery, open and click rates.
6. **Top events** and **By module** list what sends the most, with each one's read rate.
7. **Why deliveries were skipped** lists the reasons, such as **Quiet hours** or **No address**, per channel.

## Good to know
- Skips are normal. Most come from people's own preferences, quiet hours or missing addresses.
- Opens and clicks are counted only for channels that report them, mostly email.
- An event with many sends and a low read rate is a good candidate for a digest or a rule. See [Create notification delivery rules](/guide/notifications/create-notification-delivery-rules).
- To see why one person did or didn't get a notification, use the [Delivery log](/guide/notifications/check-the-notification-delivery-log).
- AI assistants and API clients can read the same figures with the `notifications_analytics_read` tool.
