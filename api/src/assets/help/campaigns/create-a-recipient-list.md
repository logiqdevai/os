---
title: Create a recipient list
summary: Make a fixed list of people for campaigns, and add them by pasting addresses from a spreadsheet.
order: 40
keywords: [recipient list, mailing list, static list, import contacts, paste emails, csv, audience]
permissions: [communications.recipient_lists.read, communications.recipient_lists.create, communications.recipient_lists.update, communications.recipient_lists.archive, communications.recipient_lists.delete, communications.trash.manage]
mcp_tools: [communications_recipient_lists_read, communications_recipient_lists_create, communications_recipient_lists_update, communications_trash_list, communications_trash_restore, communications_recipient_lists_get, communications_recipient_lists_members_list, communications_recipient_lists_edit, communications_recipient_lists_remove_member, communications_recipient_lists_archive, communications_recipient_lists_restore, communications_recipient_lists_delete]
related: [build-an-audience-segment, create-and-send-a-campaign, manage-unsubscribes-consent-and-topics, restore-from-the-trash]
---

A recipient list is a fixed group of contacts, team members or imported addresses. Unlike a segment, it only changes when you change it.

## Before you start
- You need permission to create recipient lists, and permission to update them to add people.

## Create the list
1. Go to [Recipient lists](/campaigns/lists) and click **New list**.
2. Enter a **Name** (for example "Webinar attendees"), pick the **Channel** (**Email and SMS**, or one of them) and add a **Description**.
3. Click **Create list**.

## Add people
1. Open the list and click **Add people**.
2. Paste one person per line, as `email`, `Name <email>`, or a CSV row with a name and an email (or a phone number for SMS lists).
3. Confirm to add them.

## Good to know
- Only import people who agreed to hear from you.
- Each member shows whether it is a CRM **Contact**, a team **Member** or an **Imported** address.
- **Archive** (in a list's row actions on [Recipient lists](/campaigns/lists)) keeps a list but stops it from being picked for new campaigns. To bring it back, pick **Archived** in the filter on [Recipient lists](/campaigns/lists) and choose **Restore** in the row actions, or click **Restore** on the list page.
- Deleting a list moves it to the [Campaigns trash](/campaigns/trash). While it is there, campaigns that use it get no recipients from it. Restore it until the trash period ends (30 days by default); then the list and its members are deleted permanently. Contacts stay in the CRM. A list used by a scheduled or sending campaign can't be deleted, and a new list can't take the name of a list in the trash. Deleting for good needs permission to manage the Campaigns trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
