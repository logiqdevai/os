---
title: Schedule, repeat or A/B test a campaign
summary: Send a campaign later, in each recipient's time zone, on a repeating schedule, or test subject variants and send the winner.
order: 60
keywords: [schedule campaign, send later, recurring campaign, repeat, time zone, a/b test, split test, subject line test, winner]
permissions: [communications.campaigns.update, communications.campaigns.send]
mcp_tools: [communications_campaigns_variants_read, communications_campaigns_variants_set, communications_campaigns_pick_winner, communications_campaigns_cancel, communications_campaigns_unschedule, communications_campaigns_pause, communications_campaigns_resume]
related: [create-and-send-a-campaign, track-campaign-results]
---

In the campaign wizard you can choose when the campaign goes out, repeat it, or try several variants on part of your audience first.

## Before you start
- You need permission to update campaigns, and permission to send them to schedule.
- Start a campaign first. See [Create and send a campaign](/guide/campaigns/create-and-send-a-campaign).

## Schedule for later
1. On the **Schedule** step, under **When**, choose **Schedule for later**.
2. Set **Send at (your local time)** and the **Time zone of the send time**.
3. Turn on **Deliver in each recipient's time zone** if everyone should get it at the same local time (for example 9:00). Contacts without a time zone get it at the campaign time.

## Repeat a campaign
1. On the **Schedule** step, set **Repeat** to **Every day**, **Every week** or **Every month**.
2. Set **Every** (the interval), the weekdays under **On** for weekly campaigns, and an optional **Ends on** date. Empty keeps repeating.

Each run sends to the people in the audience at that time. The campaign's **Approvals & runs** tab lists every run.

## A/B test an email
1. On the **Content** step, turn on **A/B test**.
2. Choose **Winner by**: **Open rate** or **Click rate**.
3. Pick the **Test group**, for example "20% test, 80% get the winner", or **Everyone (split only, no winner send)**.
4. Choose **Pick the winner after** (1 hour to 2 days).
5. Click **Add variant** and write each variant's subject and optional preheader.

## Change plans
On the campaign page:
- **Unschedule** puts a scheduled campaign back to draft so you can edit it.
- **Pause** and **Resume** stop and continue a campaign that is sending.
- **Cancel campaign** drops messages not yet sent. Messages already sent are not recalled.

## Good to know
- A/B tests are not available on repeating campaigns.
- The **Results** tab of an A/B campaign shows how each variant did.
