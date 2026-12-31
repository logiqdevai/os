---
title: Set up email and SMS senders
summary: Verify your sending domain, add the addresses and numbers you send from, pick a default sender and set the email footer.
order: 80
keywords: [sender, from address, sending domain, spf, dkim, dns, verify domain, sms number, twilio, footer, deliverability]
permissions: [communications.sender_identities.manage, communications.settings.manage, communications.trash.manage]
mcp_tools: [communications_sender_identities_manage, communications_trash_retention_update]
related: [create-and-send-a-campaign, approve-a-campaign, send-a-one-off-email-or-sms, restore-from-the-trash]
---

Senders are the email addresses and phone numbers your campaigns and messages come from. Email senders are verified through their domain, so your mail lands in the inbox instead of spam.

## Before you start
- You need permission to manage senders. The **Policy** tab needs permission to manage communication settings.
- Your organization's email provider (and Twilio for SMS) must be connected in [Integrations](/admin/integrations). Provider keys are managed there, never on this page.

## Verify your domain
1. Go to [Senders & settings](/campaigns/senders) and open the **Domains** tab.
2. Enter the domain you send from (for example `mail.yourcompany.com`) and click **Add domain**.
3. Add the DNS records shown (Type, Name, Value) at your domain provider.
4. Click **Check DNS**. The status changes once the records are found.

## Add a sender
1. Open the **Senders** tab and click **Add sender**.
2. Pick the **Channel**. For email, enter the **Email address**; for SMS, the **Number or sender id** (your Twilio number or an alphanumeric id).
3. Enter a **Display name** and an optional **Reply-to**.
4. Turn on **Default sender** if messages that don't pick a sender should use this one.
5. Click **Add sender**.

Use **Re-check**, **Make default** or **Remove** on a sender later.

## Set the policy
On the **Policy** tab:
- **Providers** shows whether email and SMS are **Connected**.
- **Approval** turns on **Campaigns need approval**. See [Require and give campaign approval](/guide/campaigns/approve-a-campaign).
- **Email footer** holds the postal address shown in the unsubscribe footer of marketing email. Anti-spam law requires it in most countries.

Changes on this tab are saved as you edit.

## Good to know
- The **Trash** tab sets **Keep trashed items for**: how long deleted campaigns, templates, segments and recipient lists stay in the [Campaigns trash](/campaigns/trash) before they are deleted permanently. It follows the organization default unless you pick a period. Changing it needs permission to manage the Campaigns trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Removing a domain makes its senders unverified for new sends.
- **Tracking domain**: a domain added through the API with a `tracking_domain` (for example `links.yourcompany.com`) also lists a `TRACKING` CNAME record that points at our API host. Once **Check DNS** finds it, tracked links and the open pixel in emails from that domain use it instead of our domain. Your administrator must also make sure the API serves HTTPS for that host.
- More policy settings are available through the API and the AI assistant: **quiet hours** (campaign messages due inside them wait until they end), a **weekly cap** (campaign messages over it are skipped for that recipient) and **double opt-in** (on by default). Service messages such as invoices are never delayed or capped.
- Campaigns that use a removed sender need another one before they can send.
