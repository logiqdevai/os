---
title: Build an audience segment
summary: Create a saved filter over your CRM contacts, companies or team members that is evaluated again every time a campaign sends.
order: 30
keywords: [segment, audience, filter contacts, dynamic list, target group, conditions, opted in]
permissions: [communications.segments.read, communications.segments.create, communications.segments.update, communications.segments.archive, communications.segments.delete, communications.trash.manage]
mcp_tools: [communications_segments_list, communications_segments_fields, communications_segments_preview, communications_segments_create, communications_trash_list, communications_trash_restore, communications_segments_get, communications_segments_members_list, communications_segments_refresh, communications_segments_update, communications_segments_archive, communications_segments_restore, communications_segments_delete]
related: [create-a-recipient-list, create-and-send-a-campaign, manage-unsubscribes-consent-and-topics, restore-from-the-trash]
---

A segment is a saved filter, for example "customers in Greece who opted in to email". Its members are worked out again every time a campaign that uses it sends, so it stays up to date by itself.

## Before you start
- You need permission to create segments.

## Steps
1. Go to [Segments](/campaigns/segments) and click **New segment**, or open [New segment](/campaigns/segments/new).
2. Enter a **Name** and an optional **Description**.
3. Under **Who**, pick **CRM contacts**, **Contacts of companies** or **Team members**.
4. Under **Conditions**, click **Add condition**. Pick a field, an operator (for example **is**, **is not**, **is any of**) and a value. Add as many as you need.
5. Choose **Match all conditions** or **Match any condition**.
6. Pick the **Channel** (**Email and SMS**, or one of them) and turn on **Opted-in only** to skip contacts without consent on the campaign channel.
7. Check **Matching now** to see how many people match today.
8. Click **Create segment**.

## Good to know
- With no conditions, every record matches.
- The segment page shows its **Members** and where it is **Used by**.
- **Archive** (in a segment's row actions on [Segments](/campaigns/segments)) keeps a segment but stops it from being picked for new campaigns. To bring it back, pick **Archived** in the filter on [Segments](/campaigns/segments) and choose **Restore** in the row actions, or click **Restore** on the segment page.
- Deleting a segment moves it to the [Campaigns trash](/campaigns/trash). While it is there, campaigns that use it get no recipients from it; campaigns that already sent are not changed. Restore it until the trash period ends (30 days by default); then it is deleted permanently. A segment used by a scheduled or sending campaign can't be deleted. Deleting for good, emptying the trash and changing the trash period need permission to manage the Campaigns trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Need a fixed group instead? See [Create a recipient list](/guide/campaigns/create-a-recipient-list).
