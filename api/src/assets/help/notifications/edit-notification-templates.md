---
title: Edit notification templates
summary: Change the wording of notifications per event, channel and language, preview them and restore earlier versions.
order: 70
keywords: [notification template, email template, wording, subject line, notification text, translate, language, customize email]
permissions: [notifications.templates.manage]
mcp_tools: [notifications_templates_list, notifications_templates_preview, notifications_templates_get, notifications_templates_create, notifications_templates_update, notifications_templates_version_restore, notifications_templates_delete]
related: [set-organization-notification-defaults, browse-the-event-catalog]
---

Templates control the wording of notifications for each event, channel and language. Without a template, the event's own title and text are used.

## Before you start
You need permission to manage notification templates.

## Create or edit a template
1. Go to [Templates](/notifications/admin/templates). Search by title or event key, or filter by channel.
2. Click **New template**, or **Edit** on an existing one.
3. Pick the **Event**, **Channel** and **Language**.
4. Write the **Subject** (email), **Title** and **Body**. Use variables in double braces, such as `{{title}}` or `{{url}}`.
5. Optionally add a **Button label** and **Button link**.
6. Click **Preview** to see it with sample data.
7. For a new template, click **Create template**. Changes to an existing template save automatically; click **Done** when finished.

## Restore an earlier version
Every save is a new version. Under **Earlier versions**, click **Restore** next to the one you want.

## Delete a template
Open the row's actions and click **Delete**. The event's own title and text are used again.

## Good to know
- New organizations start with a set of templates you can change freely.
- You can also add templates from an event's page in the [Event catalog](/notifications/admin/events) with **Add template**.
