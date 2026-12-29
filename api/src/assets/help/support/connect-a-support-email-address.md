---
title: Connect a support email address
summary: Turn a support address such as support@yourcompany.com into an email channel, so every email becomes a conversation in your inbox.
order: 20
keywords: [email channel, support email, forward email, inbound email, resend, webhook secret, helpdesk email]
permissions: [support.inboxes.manage]
mcp_tools: [support_channels_email_setup]
related: [set-up-support-inboxes, reply-to-support-conversations, add-a-chat-widget-to-your-website]
---

An email channel receives the messages sent to your support address and turns each one into a conversation. Your replies from the inbox go back to the customer by email.

## Before you start
- You need permission to manage support inboxes.
- Create the inbox the emails should land in first. See [Set up support inboxes](/guide/support/set-up-support-inboxes).
- Emails reach Logiqdev OS through an inbound webhook, for example a Resend inbound route or your own mail forwarder.

## Steps
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click **Connect channel**.
3. In **Connect a channel**, set **Type** to **Email**, pick the **Inbox**, give the channel a **Name** (for example "Support email") and enter the **Inbound address** (for example `support@yourcompany.com`).
4. Click **Connect**.
5. On the new channel card, find **Receiving email**. Copy the inbound URL and point your Resend inbound webhook (or mail forwarder) at it.
6. Click **Set secret**. Paste the signing secret of your Resend inbound webhook (it starts with `whsec_`) and click **Save**, or click **Generate secret** if you use another forwarder. A generated secret is shown once, so copy it right away.

## Good to know
- Until a signing secret is set, inbound email is rejected. The card says "No signing secret yet" while this is the case.
- A forwarder that uses a generated secret must sign each request with the header `X-Logiq-Signature`, as shown in the dialog.
- Changing the secret makes the old one stop working at once.
- Replies go out **from the inbound address** you entered (for example `support@yourcompany.com`), with the agent’s name and your organization name as the sender name, through your organization’s email provider connection. The **Sending replies** section on the card shows which connection is used, or why sending isn’t set up yet. The address’s domain must be verified with that provider.
- Customer replies come back to the same address, so the thread stays in one conversation.
- To change the channel’s **Name**, **Inbox** or **Inbound address**, click **Edit** on the card and then **Save**. After a new address, the card shows **Not verified** until the first email arrives at it, and replies go out from the new address.
- Only emails sent to the channel’s address (or forwarded from it) become conversations. Other mail your Resend account receives is ignored.
- You don’t need a mailbox for the support address. A forwarder at your email host (for example `support@` forwarded to your Resend receiving address) is enough.
- Use the **Active** switch on the card to pause a channel without deleting it.
- You can also let the AI assistant answer email. See [Let the AI assistant answer customers](/guide/support/let-the-ai-assistant-answer-customers).
