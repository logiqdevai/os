---
title: Require and give campaign approval
summary: Make campaigns need approval before sending, submit a campaign for approval, and approve or reject it.
order: 70
keywords: [approve campaign, campaign approval, review before send, reject campaign, four eyes, sign off]
permissions: [communications.campaigns.approve, communications.settings.manage, communications.campaigns.update]
mcp_tools: [communications_campaigns_submit, communications_campaigns_approve]
related: [create-and-send-a-campaign, set-up-email-and-sms-senders]
---

Approval adds a second pair of eyes before a campaign goes out. When it is on, a campaign can't be sent until someone with approve permission approves it.

## Turn on approval
You need permission to manage communication settings.

1. Go to [Senders & settings](/campaigns/senders) and open the **Policy** tab.
2. Under **Approval**, turn on **Campaigns need approval**.
3. Optionally set **Only from** a number of recipients, so small sends skip approval.

## Submit a campaign
1. Finish the campaign wizard up to the **Review** step.
2. Click **Submit for approval**. The status becomes **Waiting for approval**.

The approvers you name get a notification that opens the campaign. When you name nobody, everyone who may approve
campaigns is notified.

## Approve or reject
You need permission to approve campaigns.

1. Open the campaign from [All campaigns](/campaigns). Filter by status **Waiting for approval** to find them.
2. Check the content and audience.
3. Click **Approve**, or **Reject** to send it back to draft. Add an optional comment so the owner knows what to change.

After approval, someone with send permission can schedule or send it.

## Good to know
- The campaign's **Approvals & runs** tab shows every decision with its comment.
