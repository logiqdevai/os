---
title: Schedule, forward and set messages to disappear
summary: Send a message later, forward it to other conversations, or make it delete itself after a time you choose.
order: 35
keywords: [schedule message, send later, scheduled send, forward, share message, self-destruct, disappearing message, ephemeral, timer, expire, auto delete]
permissions: [messaging.messages.schedule, messaging.messages.self_destruct, messaging.messages.forward, messaging.messages.post]
mcp_tools: [messaging_messages_post, messaging_messages_scheduled, messaging_messages_reschedule, messaging_messages_set_expiry, messaging_messages_forward, messaging_messages_delete]
related: [send-messages-in-a-channel, use-end-to-end-encrypted-messages, send-a-direct-message]
---

Write a message now and send it later, pass a message on to other conversations, or set a timer so it deletes itself for everyone.

## Before you start
- To send later you need permission to schedule messages. To set a timer you need permission to send self-destructing messages. To forward you need permission to forward messages. Most roles have all three.
- You also need to be able to post in the conversation.

## Send a message later
1. Write your message in the composer.
2. Click the arrow next to the **Send** button.
3. Under **Send later**, choose **In 1 hour**, **Tomorrow at 9:00** or **Monday at 9:00**, or choose **Custom date & time…** and pick a time.

Only you can see the message until it is sent. When it goes out, it appears at that moment in the conversation and notifies people as usual. The composer shows how many messages you have scheduled in that conversation.

## Manage scheduled messages
Open [Scheduled](/messages/scheduled) from the Messages sidebar. For each message you can:
- Click **Send now** to send it right away.
- Click **Reschedule** to pick another time.
- Click **Delete** to cancel it. Nobody ever sees it.

A scheduled message is not sent if, by its time, you left the conversation, the conversation was archived or its thread was deleted. It then shows **Not sent** with the reason, and you get a notification.

## Make a message disappear
1. In the composer, click the arrow next to the **Send** button and point to **Self-destruct timer**.
2. Choose **1 minute**, **1 hour**, **1 day**, **1 week** or **1 month**, or choose **Custom date & time…**. Choose **Off** to remove the timer. The timer also shows above the message box, where you can remove it.
3. Send the message as usual. You can also schedule it: the timer then starts when it is sent.

The message shows a countdown, red for the last 10 seconds. At that time it breaks into pieces that fall away like confetti, and it disappears for everyone, with its files and reactions, and "This message disappeared." takes its place.

## Change when a message disappears
1. Hover your message and click **More actions** (the **…** button).
2. Choose **Change timer**. On a message without a timer, choose **Disappear…**.
3. Choose **In 1 minute** up to **In 1 month**, choose **Custom date & time…**, or choose **Off** so it stays.

A new length counts from now. On a scheduled message, it still counts from when the message is sent. Only you can change the timer of your own messages.

## Forward a message
1. Hover the message and click **More actions** (the **…** button).
2. Choose **Forward…**.
3. Pick up to 10 conversations, and add a comment if you like.
4. Click **Forward**.

The copy shows "Forwarded from" with the original author and time. The channel name is shown only when the message came from a public channel. People mentioned in the original are not notified again.

## Good to know
- End-to-end encrypted messages cannot be forwarded, and you cannot forward into an encrypted conversation. You can schedule encrypted messages and give them a timer. If the conversation's key changes before an encrypted scheduled message is sent, it is not sent, and you send it again. See [Use end-to-end encrypted messages](/guide/messages/use-end-to-end-encrypted-messages).
- Self-destructing messages cannot be forwarded.
- A timer is not a guarantee: someone can still copy the text or take a screenshot before it disappears.
- When your organization has placed a legal hold on the conversation, a disappearing message is hidden from view but kept for the hold.
