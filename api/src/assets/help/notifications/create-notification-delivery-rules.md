---
title: Reduce notification noise with delivery rules
summary: Deduplicate, coalesce, throttle or suppress notifications before they are delivered.
order: 80
keywords: [delivery rules, too many notifications, spam, duplicate notifications, throttle, rate limit, coalesce, suppress, noise]
permissions: [notifications.delivery_rules.manage]
mcp_tools: [notifications_delivery_rules_list, notifications_delivery_rules_create, notifications_delivery_rules_update, notifications_delivery_rules_delete]
related: [set-organization-notification-defaults, check-the-notification-delivery-log]
---

When an event fires too often, delivery rules keep people from being flooded. Rules run before delivery.

## Before you start
You need permission to manage delivery rules.

## Steps
1. Go to [Delivery rules](/notifications/admin/rules) and click **New rule**.
2. Enter a **Name**, for example `One SLA warning per ticket per hour`.
3. Pick the **Kind**:
   - **Deduplicate** - never send the same event about the same record twice inside the window.
   - **Coalesce** - fold repeated events into the recipient's unread notification.
   - **Throttle** - at most a set number of notifications per recipient inside the window.
   - **Suppress** - drop matching events.
4. Under **Applies to**, choose **Every event**, **One module** or **One event**, and the **Channel** (**Every channel**, **In-app** or **Email**).
5. Set the **Window (min)**, and for throttling the **Max per window**. For coalescing, choose **Group by**.
6. Set the **Order**. Rules run lowest order number first.
7. Click **Create rule**.

To pause a rule, turn off **Active**. To remove it, use **Delete** in the row's actions.

## Good to know
- Mandatory events are never filtered by rules.
- Even without rules, the same event never reaches a person twice.
- To see what a rule skipped, check the [Delivery log](/notifications/admin/log) and filter by skip reason.
