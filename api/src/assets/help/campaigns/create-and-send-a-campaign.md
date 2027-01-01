---
title: Create and send a campaign
summary: Send a bulk email or SMS to your lists and segments in four steps: audience, content, schedule and review.
order: 50
keywords: [campaign, newsletter, bulk email, mass email, email blast, sms campaign, marketing email, send campaign]
permissions: [communications.campaigns.create, communications.campaigns.update, communications.campaigns.send, communications.campaigns.archive, communications.campaigns.delete, communications.trash.manage]
mcp_tools: [communications_campaigns_create, communications_campaigns_update, communications_campaigns_set_audience, communications_campaigns_preflight, communications_campaigns_send, communications_campaigns_archive, communications_campaigns_restore, communications_trash_list, communications_trash_restore, communications_campaigns_audience_resolve, communications_campaigns_test_send, communications_campaigns_duplicate, communications_campaigns_delete, communications_overview_read, communications_settings_get, communications_settings_update]
related: [build-an-audience-segment, create-a-recipient-list, schedule-repeat-or-ab-test-a-campaign, approve-a-campaign, track-campaign-results, restore-from-the-trash]
---

A campaign sends one email or SMS to many people at once, from your recipient lists and segments. The wizard walks you through four steps: **Audience**, **Content**, **Schedule** and **Review**.

## Before you start
- You need permission to create campaigns. Sending needs permission to send campaigns; without it you can prepare a draft and someone else sends it.
- Have at least one [recipient list](/guide/campaigns/create-a-recipient-list) or [segment](/guide/campaigns/build-an-audience-segment).
- Have a verified sender. See [Set up email and SMS senders](/guide/campaigns/set-up-email-and-sms-senders).

## 1. Audience
1. Go to [All campaigns](/campaigns) and click **New campaign**, or open [New campaign](/campaigns/new).
2. Enter a **Campaign name** and pick the **Channel** (**Email** or **SMS**). The channel is fixed after the first save.
3. Add an optional **Internal note** (goal, offer, who asked for it).
4. Mark the lists and segments to **Include**, and any to **Exclude**. Excluded sources remove their people from the included ones.
5. Click **Next**. This saves the campaign as a draft.

## 2. Content
1. **Start from a template**, or choose **No template — write it here**.
2. Pick the **Sender**. Only verified senders can send.
3. For email, set the **From name**, **Reply-to**, **Subject**, **Preview text** and **Email body (HTML)**. For SMS, write the **Message**.
4. Use variables like `{{first_name}}` and check **Preview with sample data**.
5. Click **Next**.

## 3. Schedule
1. Under **When**, choose **Send right after review** or **Schedule for later** and set the time.
2. Optionally set a **Throttle (messages per hour)** to spread large sends.
3. Keep **Only contacts who opted in** on for marketing.
4. For email, choose whether to **Track opens and clicks**.
5. Optionally pick a **Topic**, so people who unsubscribed from that topic are skipped.
6. Click **Next**.

## 4. Review and send
1. Read the **Summary** and the **Pre-send checks**. Fix anything they flag and click **Re-check**.
2. Check **Recipients** to see how many people will receive it.
3. Under **Send a test**, enter up to 5 addresses and click **Send**. Tests use sample data and are not counted.
4. Click **Send now** (or **Schedule**).

If your organization requires approval, click **Submit for approval** instead. See [Approve a campaign](/guide/campaigns/approve-a-campaign).

## Good to know
- Suppressed addresses and contacts without opt-in are skipped automatically.
- A campaign that was already scheduled or sent can't be edited. **Duplicate** it from the campaign page to send again.
- On SMS campaigns, "Reply STOP to opt out." is added automatically.
- **Archive** (in a campaign's row actions or the **…** menu on the campaign page) hides a campaign that is not scheduled or sending from the list and keeps its history and statistics. To bring it back, pick **Archived** in the filter on [All campaigns](/campaigns), then choose **Restore** in the row actions or on the campaign page.
- **Delete** on [All campaigns](/campaigns) moves a campaign that never sent anything to the [Campaigns trash](/campaigns/trash). Restore it from there until the trash period ends (30 days by default); then it is deleted permanently. Cancel a scheduled or sending campaign first; campaigns that sent messages are kept for history, so archive them instead. Deleting for good needs permission to manage the Campaigns trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
