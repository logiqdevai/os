---
title: Set organization notification defaults
summary: Choose what members get unless they change it themselves, and make critical events mandatory.
order: 60
keywords: [notification defaults, organization default, mandatory notification, force notification, cannot mute, default channels, event override]
permissions: [notifications.defaults.manage]
mcp_tools: [notifications_defaults_manage, notifications_event_types_list, notifications_defaults_list, notifications_defaults_remove]
related: [set-organization-notification-settings, edit-notification-templates, set-notification-preferences]
---

Organization defaults decide which notifications members get, and on which channels, until they choose otherwise. You can also make some events mandatory so nobody can mute them.

## Before you start
You need permission to manage notification defaults.

## Set a module default
1. Go to [Organization defaults](/notifications/admin/defaults).
2. Under **Module defaults**, click the edit button next to a module.
3. Turn **Notify members** on or off, pick the **Channels**, and choose the **Email delivery**: **Right away**, **In a digest** or **Off**.
4. Click **Create** (or **Done** when you edit an existing default). It applies to every event of the module that has no override of its own.

## Override one event or make it mandatory
1. Under **Event overrides and mandatory events**, click **Add override** and choose the event.
2. Set the channels and delivery as above.
3. Turn on **Mandatory** for events nobody may mute, such as security alerts, SLA breaches and legal notices. Members' own settings are ignored for these.
4. Click **Create** (or **Done** when you edit an existing override).

An event override wins over its module default. Use the reset button to go back to the module or platform default.

## Good to know
- Members can still change non-mandatory notifications in their own [Preferences](/notifications/preferences).
- Every change is recorded in the audit log.
- To see every event that can be sent, open the [Event catalog](/notifications/admin/events).
