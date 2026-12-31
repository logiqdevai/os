---
title: Set up support inboxes
summary: Create a shared inbox for each team that answers customers, and choose how new conversations are assigned.
order: 10
keywords: [inbox, shared inbox, routing, round robin, auto reply, signature, support team, queue, archive inbox, restore inbox]
permissions: [support.inboxes.read, support.inboxes.manage]
related: [connect-a-support-email-address, add-a-chat-widget-to-your-website, connect-form-api-and-phone-channels, reply-to-support-conversations]
---

An inbox is a shared queue for one team, for example "Customer success" or "Technical support". Every channel (email, website widget, client portal, form, API, phone) delivers its conversations into an inbox, and tickets are routed into inboxes too.

## Before you start
- You need permission to manage support inboxes to create or change inboxes. People who can only view inboxes see the list read-only.

## Steps
1. Go to [Inboxes & channels](/support/channels). The **Inboxes** tab opens first.
2. Click **New inbox**.
3. Fill in the form:
   - **Name** and an optional **Description**.
   - **Project (optional)** — the client project this inbox serves, for example when you put a support bubble inside that client's app. Your team sees the project and client on every conversation, the AI assistant answers about that project and only uses general articles or articles of that project, and new tickets get the project.
   - **Assignment** — how new conversations get an owner: **Manual**, **Round robin**, **Load balanced** or **Skill based**.
   - **Automatic reply** — sent once when a customer starts a conversation in this inbox: by email on email conversations, in the chat or portal otherwise. It doesn't count as your first response for SLAs, and it isn't sent when the channel's AI assistant answers on its own. Leave it empty if you don't want one.
   - **Email signature** — added below every email reply sent from this inbox, by your team or the AI assistant. Use plain text, or paste HTML from a signature generator to add links and a logo; a preview appears under the field. Chat widget replies don’t include it. Leave it empty to use the **Default email signature** from [Support settings](/support/settings).
4. Click **Create inbox**.

To change an inbox later, open it from the list. Changes are saved as you type; click **Done** when you are finished.

## Good to know
- One inbox is marked **Default**. Client portal requests always arrive there, and new tickets use it unless you pick another. You can change the default inbox in [Support settings](/support/settings) on the **General** tab.
- Replies are sent from the address of the inbox’s email channel, through your organization’s email provider connection. See [Connect a support email address](/guide/support/connect-a-support-email-address).
- For one inbox per client project, give each project its own inbox and website widget channel. The inbox list shows each inbox's project and client.
- Archiving an inbox stops its channels from receiving new conversations. Existing conversations stay where they are.
- To bring an archived inbox back, switch the inbox list from **Active** to **Archived** and click **Restore**. Its channels stay off until you switch them on again on the **Channels** tab.
- Next, connect the channels customers use to reach this inbox: [Connect a support email address](/guide/support/connect-a-support-email-address), [Add a chat widget to your website](/guide/support/add-a-chat-widget-to-your-website) or [Connect a form, API or phone channel](/guide/support/connect-form-api-and-phone-channels).
