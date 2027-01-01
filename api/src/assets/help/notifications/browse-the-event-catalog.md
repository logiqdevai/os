---
title: Browse the event catalog
summary: See every event a module can send, its defaults, templates and rules, and register your own organization events.
order: 75
keywords: [event catalog, event types, notification events, custom event, register event, what notifications exist]
permissions: [notifications.event_types.manage, notifications.defaults.manage, notifications.templates.manage]
mcp_tools: [notifications_event_types_list, notifications_event_types_get, notifications_event_types_create, notifications_event_types_update, notifications_event_types_deprecate]
related: [set-organization-notification-defaults, edit-notification-templates, create-notification-delivery-rules]
---

The [Event catalog](/notifications/admin/events) lists every event the apps can send as a notification, such as a mention, an assignment or an overdue invoice.

## Before you start
You need one of the notification admin permissions (defaults, templates, delivery rules or event types). Registering your own events needs permission to manage event types.

## Look up an event
1. Go to [Event catalog](/notifications/admin/events).
2. Search by key or name, or filter by module and scope (**Platform** or **This organization**).
3. Click an event to see its **Definition**, **Organization default**, **Templates**, **Recent events** and **Delivery rules**.

From there you can change its default, **Add template**, or check how often it was sent in the last 30 days.

## Register your own event
Organization events can be sent by Automation and used in templates, defaults and rules.

1. Click **Register event**.
2. Choose the **Module** and enter a **Key**, for example `agency.client_review_due`. The key cannot change later.
3. Enter the **Name**, **Description**, **Category**, **Priority** and **Default channels**.
4. Click **Register**.

To retire one of your events, open it and click **Deprecate**. History is kept, but it can no longer be sent.

## Good to know
- Platform events cannot be edited, but you can adapt them with defaults and templates.
- Event types register themselves the first time a module sends them.
