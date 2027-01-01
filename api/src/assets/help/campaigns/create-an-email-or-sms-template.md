---
title: Create an email or SMS template
summary: Write reusable email or SMS content with {{variables}}, preview it with sample data and publish a version for campaigns and messages.
order: 20
keywords: [template, email template, sms template, newsletter template, variables, merge fields, publish template, versions]
permissions: [communications.templates.read, communications.templates.create, communications.templates.update, communications.templates.archive, communications.templates.delete, communications.trash.manage]
mcp_tools: [communications_templates_list, communications_templates_get, communications_templates_create, communications_templates_update, communications_templates_publish, communications_templates_preview, communications_trash_list, communications_trash_restore, communications_templates_version_get, communications_templates_edit, communications_templates_duplicate, communications_templates_archive, communications_templates_restore, communications_templates_delete]
related: [create-and-send-a-campaign, send-a-one-off-email-or-sms, write-campaign-content-with-ai, restore-from-the-trash]
---

Templates hold content you send again and again: a newsletter, a welcome email, an SMS reminder. Campaigns and one-off messages always use a template's published version.

## Before you start
- You need permission to create templates. Editing, archiving and deleting need their own permissions.

## Steps
1. Go to [Templates](/campaigns/templates) and click **New template**, or open [New template](/campaigns/templates/new).
2. Enter a **Name** and pick the **Channel** (**Email** or **SMS**) and a **Category**, for example **Marketing campaign**, **Welcome** or **Payment reminder**.
3. For email, write the **Subject**, the **Preview text** and the **Body (HTML)**. For SMS, write the **Message**.
4. Use variables in double curly braces, for example `Hi {{first_name}}`.
5. Add a **Description** if it helps others pick the right template.
6. Click **Create**. The template starts as a draft.
7. Check **Preview with sample data**, then click **Publish v1**.

## Change a template
1. Open the template. Edits are saved automatically into a new draft version.
2. Add a **Change note** that says what changed.
3. Click **Publish** (with the new version number) to make the new version live.

The **Versions** section lists every version, marked **Published**, **Draft** or **Previous**.

## Good to know
- From the list you can **Duplicate**, **Archive**, **Restore** or **Delete** a template. **Delete** moves it to the [Campaigns trash](/campaigns/trash), where it can be restored until the trash period ends (30 days by default); then it is deleted permanently with all its versions. Messages already sent keep their content. A template used by a scheduled or sending campaign can't be deleted. Deleting for good needs permission to manage the Campaigns trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Filter the list by channel, category or archived state. An archived template opens read-only; click **Restore** on its page (or in its row actions under **Archived**) to edit and use it again.
