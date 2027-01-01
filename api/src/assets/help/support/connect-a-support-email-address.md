---
title: Connect a support email address
summary: Turn a support address such as support@yourcompany.com into an email channel through Resend or SendGrid, so every email becomes a conversation in your inbox.
order: 20
keywords: [email channel, support email, forward email, inbound email, resend, sendgrid, inbound parse, mx record, subdomain, alias, webhook secret, helpdesk email]
permissions: [support.inboxes.manage]
mcp_tools: [support_channels_email_setup, support_channels_create, support_channels_update, support_channels_verify]
related: [set-up-support-inboxes, reply-to-support-conversations, connect-email]
---

An email channel receives the messages sent to your support address and turns each one into a conversation. Your replies from the inbox go back to the customer by email.

## Before you start
- You need permission to manage support inboxes.
- Create the inbox the emails should land in first. See [Set up support inboxes](/guide/support/set-up-support-inboxes).
- Connect Resend, SendGrid or SMTP for sending. See [Connect your email provider](/guide/ai-and-integrations/connect-email). Receiving works with Resend, SendGrid or any forwarder that can sign requests.

## Create the channel
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click **Connect channel**.
3. Set **Type** to **Email**, pick the **Inbox**, give the channel a **Name** (for example "Support email") and enter the **Inbound address** (for example `support@yourcompany.com`).
4. Click **Connect**. The channel page opens with an **Email setup** guide.

## Choose where customer email arrives
You don't need a mailbox for the support address. Pick one of these:
- **Forward from your mailbox** — keep your current email host (Hostinger, Google Workspace, Microsoft 365…) and forward the support address to your provider's receiving address. If your host only forwards from an existing mailbox, add the support address as an alias of that mailbox and forward the mailbox.
- **A subdomain for support** — point the MX record of a subdomain (for example `help.yourcompany.com`) at your provider. Resend shows the record when you add a receiving domain; for SendGrid use `mx.sendgrid.net` with priority 10.
- **The provider's own address** — Resend gives each account an address like `anything@<id>.resend.app`. Use it to test, or as the target of a forwarder.

## Connect Resend
1. In Resend, open **Webhooks** and click **Add webhook**.
2. Paste the inbound URL from the channel page and choose only the event **email.received**.
3. Copy the webhook's **Signing secret** (it starts with `whsec_`).
4. On the channel page, click **Set secret**, paste it and click **Save**.

Resend calls the webhook for every email your account receives. The channel keeps only mail sent to its address.

## Connect SendGrid
1. Add an MX record for a receiving subdomain, for example `parse.yourcompany.com` → `mx.sendgrid.net`, priority 10.
2. On the channel page, click **Set secret** and then **Generate secret**. Copy the **SendGrid Inbound Parse URL**. It is shown once and contains the secret.
3. In SendGrid, open **Settings → Inbound Parse**, click **Add Host & URL**, pick the subdomain and paste the URL. Leave **POST the raw, full MIME message** off.
4. Forward the support address to an address on that subdomain, or use that address as the channel's address.

SendGrid can't sign its requests, so treat the URL like a password. Generate a new secret to replace it. Attachments are not stored yet.

## Use another forwarder
Click **Set secret** and **Generate secret**. Your forwarder posts each email as JSON to the inbound URL and signs it with the header `X-Logiq-Signature`, as shown in the dialog.

## Send replies
- Replies go out **from the inbound address** you entered, with the agent's name, through your organization's email connection (Resend, SendGrid or SMTP). **Sending replies** on the channel page shows which connection is used, or why sending isn't set up yet.
- Verify your domain with the provider so replies don't land in spam: in Resend under **Domains**, in SendGrid under **Settings → Sender Authentication**.
- Replies set **Reply-To** to the plain support address, so they work with forwarding aliases that don't accept `support+tag@` addresses. Customer replies come back through the same route and join the same conversation, matched by the `[#…]` tag in the subject or the email's reply headers.
- People the customer copied (**Cc**) are copied on your replies too. See [Reply to support conversations](/guide/support/reply-to-support-conversations#people-copied-on-email-replies).

## Good to know
- Send a test email to the support address. It appears in the inbox, and the channel shows **Verified** after the first email arrives.
- Until a secret is set, inbound email is rejected. Changing the secret makes the old one stop working at once.
- To change the channel's **Name**, **Inbox** or **Inbound address**, click **Edit** on the channel page. After a new address, the channel shows **Not verified** until the first email arrives at it.
- Turn off **Active** to pause a channel. **Remove** deletes it; its conversations stay in the inbox.
- You can also let the AI assistant answer email. See [Let the AI assistant answer customers](/guide/support/let-the-ai-assistant-answer-customers).
