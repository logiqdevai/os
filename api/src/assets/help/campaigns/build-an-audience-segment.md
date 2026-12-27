---
title: Build an audience segment
summary: Create a saved filter over your CRM contacts, companies or team members that is evaluated again every time a campaign sends.
order: 30
keywords: [segment, audience, filter contacts, dynamic list, target group, conditions, opted in]
permissions: [communications.segments.read, communications.segments.create, communications.segments.update]
mcp_tools: [communications_segments_list, communications_segments_fields, communications_segments_preview, communications_segments_create]
related: [create-a-recipient-list, create-and-send-a-campaign, manage-unsubscribes-consent-and-topics]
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
- Archived segments can't be picked for new campaigns. Deleting a segment doesn't change the recipients of campaigns that already used it.
- Need a fixed group instead? See [Create a recipient list](/guide/campaigns/create-a-recipient-list).
