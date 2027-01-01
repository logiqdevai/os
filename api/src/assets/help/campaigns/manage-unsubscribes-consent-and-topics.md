---
title: Manage unsubscribes, consent and topics
summary: Keep people who must not be contacted on the suppression list, see who opted in, and let recipients pick topics instead of unsubscribing from everything.
order: 90
keywords: [unsubscribe, opt out, suppression list, bounce, spam complaint, consent, gdpr, opt in, double opt in, topics, preference center, subscription]
permissions: [communications.suppressions.manage, communications.consents.read, communications.consents.manage]
mcp_tools: [communications_suppressions_manage, communications_consents_read, communications_consents_manage, communications_topics_list, communications_topics_create, communications_topic_subscriptions_read, communications_topic_subscriptions_manage, communications_contact_consents_get, communications_suppressions_list, communications_suppressions_remove, communications_topics_get, communications_topics_update, communications_topics_archive, communications_topics_restore, communications_topics_delete]
related: [create-and-send-a-campaign, build-an-audience-segment, create-a-recipient-list]
---

Every send is checked against three things: the suppression list (who must not be contacted), consent (who agreed to marketing) and topics (what each person chose to hear about).

## Before you start
- Managing the suppression list needs permission to manage suppressions. Viewing consent needs permission to read consents.

## The suppression list
1. Go to [Suppressions, consent & topics](/campaigns/suppressions). The **Suppression list** tab opens first.
2. Unsubscribes, hard bounces and spam complaints are added automatically.
3. To add an address yourself, click **Add**. Pick the **Channel**, enter the **Address**, choose a **Reason** and add **Notes**.
4. Turn on **Block every message** to also stop invoices, contract emails and other service messages. Otherwise only marketing is blocked.
5. Click **Suppress**.

To allow an address again, use **Remove suppression**. Only do this if the person asked to be contacted again.

## Consent
Open the **Consent** tab to see, per contact and channel, whether they **Opted in**, are **Waiting for confirmation**, **Opted out** or **Unknown**. Consent is recorded when contacts opt in through forms, imports or the CRM, and when they unsubscribe.

With **double opt-in** (on by default), a new opt-in shows **Waiting for confirmation** and the contact gets an email or SMS with a confirmation link, valid for 7 days. It becomes **Opted in** when they confirm. Only confirmed contacts get campaigns that need opt-in.

## Topics
Topics let recipients pick what they hear about (newsletter, product news, events).

1. Open the **Topics** tab and click **New topic**.
2. Enter a **Name** and **Description**, and pick the **Channel**.
3. Turn on **Subscribed by default** if contacts who never chose should get this topic.
4. Click **Create topic**.
5. Pick the topic on the **Schedule** step of a campaign. People who opted out of the topic are skipped.

Recipients choose topics on the preference page linked in every marketing email.

## Good to know
- A topic campaign needs both the topic subscription and consent for the channel.
- Deleting a topic deletes its subscriptions too. Archive it instead to keep the history.
