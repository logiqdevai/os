---
title: Connect a form, API or phone channel
summary: Turn Docs form responses, requests from your own systems, and logged phone calls into support conversations in an inbox.
order: 35
keywords: [form channel, request form, contact form, web form, api channel, create conversation api, phone channel, log a call, call log, phone support, incoming call, outgoing call, call notes]
permissions: [support.inboxes.manage, support.conversations.create, support.conversations.reply, docs.forms.read, organizations.api_keys.manage]
mcp_tools: [support_channels_read, support_conversations_create, support_calls_log_new, support_calls_log, support_channels_create, support_channels_update]
related: [set-up-support-inboxes, connect-a-support-email-address, reply-to-support-conversations, build-a-form, share-a-form-and-review-responses]
---

Besides email, the chat widget and the client portal, three more channel types feed conversations into an inbox:

- **Form**: each response to a Docs form opens a conversation.
- **API**: your own systems open conversations through the API.
- **Phone**: your team logs the calls they take or make.

Replies to these conversations go to the customer by email when the conversation has their address.

## Before you start
- You need permission to manage support inboxes to connect a channel.
- Create the inbox first. See [Set up support inboxes](/guide/support/set-up-support-inboxes).
- Your replies are sent from the inbox's email channel. Connect one to the same inbox, or replies can't reach customers. See [Connect a support email address](/guide/support/connect-a-support-email-address).

## Connect a channel
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click **Connect channel**.
3. Pick the **Type** and the **Inbox**, then give the channel a **Name**.
4. Fill in what the type needs (see below), then click **Connect**. The channel page opens with its setup.

## Form
1. In **Form**, pick the Docs form customers fill in. Picking a form also needs permission to read Docs forms.
2. On the channel page, the **Form** section shows the form, whether it accepts responses, and its public link.

Each response opens a conversation with the answers as the first message. The name, email and phone questions become the customer, and a matching CRM contact is linked by email. Open the conversation's **Form response** link to see the response in Docs.

- Publish the form in [Forms](/docs/forms) so it accepts responses. To share it with customers, turn on anonymous responses: published anonymous forms get a public link.
- Add an **Email** question so your replies can reach the customer. On an anonymous form the customer is only what they typed (name, email and phone questions). On other forms, signed-in members are identified by their account.

## API
The channel page shows the **Channel id**, the **Endpoint** (`POST /support/conversations`) and a ready-to-run example.

1. Create an API key with the `support.conversations.create` permission in [API keys](/admin/api-keys).
2. From your system, send the key in the `X-API-Key` header, with `channel_id` and the first message (`body`). Add `first_message_kind: "CUSTOMER"` for a request from a customer, plus `customer_name`, `customer_email` and a `subject`.

The conversation lands in the channel's inbox and counts on this channel. AI agents can do the same with the `support_conversations_create` MCP tool.

## Phone
1. Optionally enter the **Support number** customers call.
2. After a call, click **Log a call**. It's on the channel page, and at the top of the [inbox](/support) list once a phone channel is connected.
3. Choose **Incoming** or **Outgoing**, the **Minutes**, and the caller: a CRM contact, or a name, phone and email. Add a **Subject** and write the **Notes**.
4. Click **Log call**. The conversation opens, assigned to you.

To log a later call with the same customer, open the conversation and click the phone button at the top. The thread shows each call as **Incoming call** or **Outgoing call** with its length.

## Good to know
- Call notes stay in the conversation. They are never sent to the customer.
- An incoming call reopens a resolved conversation, like a customer reply. An outgoing call counts as your team's response.
- Calls aren't recorded or dialled from the app: the Phone channel is where your team logs them.
- The AI assistant doesn't answer on form, API or phone channels.
- Pausing a channel (**Active** off) stops new conversations through it. Removing it keeps the existing conversations.
