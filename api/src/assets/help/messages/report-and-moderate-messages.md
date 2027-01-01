---
title: Report and moderate messages
summary: Report a message that breaks the rules, and as a moderator review reports, warn, hide, delete, mute or ban.
order: 90
keywords: [report message, moderation, abuse, harassment, spam, ban, mute user, warn, restriction]
permissions: [messaging.moderation.manage, messaging.messages.read]
mcp_tools: [messaging_messages_report, messaging_moderation_reports, messaging_moderation_review, messaging_moderation_report_get, messaging_restrictions_list, messaging_restrictions_create, messaging_restrictions_lift]
related: [send-messages-in-a-channel, set-message-retention-legal-holds-and-exports, use-end-to-end-encrypted-messages]
---

Anyone can report a message. Moderators review the reports and decide what happens. Every decision is audited.

## Report a message
1. Hover the message and click **More actions** (the **…** button).
2. Choose **Report message**.
3. Pick a **Reason**: **Spam**, **Harassment or abuse**, **Shares sensitive data**, **Off topic** or **Something else**.
4. Add **Details (optional)** and click **Report**.

The author does not see who reported the message. Only messages that were actually sent can be reported, not someone's scheduled message.

### Report an encrypted message
Moderators can't read end-to-end encrypted messages. When you report one, keep **Share the text of this encrypted message with the moderators** ticked to send them the text. The sender's signature goes with it, so moderators can see it is exactly what the sender wrote. Untick it to report without the text.

## Review reports (moderators)
You need permission to manage moderation.

1. Go to [Moderation](/messages/admin/moderation). The **Reports** tab lists reported messages.
2. Open a report. You see the message with a little context around it. For an encrypted message you see the text only if the reporter shared it, marked **signature verified** when it matches what the sender wrote.
3. Choose the **Action**:
   - **No action** — close the report without changes.
   - **Warn the author** — record a warning; the message stays.
   - **Hide the message** — removed from the channel, kept for audit.
   - **Delete the message** — content erased permanently.
   - **Mute the author here** — they can't post in this channel.
   - **Ban the author here** — removed from the channel, can't post and can't join it again until the ban ends or is lifted.
4. For mutes and bans, pick how long: **24 hours**, **7 days**, **30 days** or **Until lifted**.
5. Write a **Reason** (kept in the audit log) and an optional **Internal note**.
6. Click **Apply**. You can also click **Mark under review** or **Dismiss**.

## Lift a restriction
1. Open the **Restrictions** tab on [Moderation](/messages/admin/moderation).
2. Click **Lift** next to the mute or ban and confirm.
