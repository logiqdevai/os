---
title: Use end-to-end encrypted messages
summary: Set up your encryption keys, then send messages that only the people in the conversation can read.
order: 120
keywords: [encryption, encrypted, e2ee, end-to-end, secret message, private, lock, passphrase, recovery key, safety code, verify, verified, key changed]
permissions: [messaging.encryption.use, messaging.messages.read]
related: [manage-encryption-for-your-organization, send-a-direct-message, create-and-join-channels, report-and-moderate-messages]
---

End-to-end encrypted messages are locked in your browser before they are sent. Only the people in the conversation can open them. The server, administrators, search, AI and integrations only ever see scrambled text.

## Before you start
- Your organization must allow encrypted conversations. An administrator turns them on in [Encryption](/messages/admin/encryption).
- You need permission to use encryption to set up keys and to send encrypted messages. Reading only needs your keys.

## Set up your keys
1. Go to [Encryption](/messages/encryption) in Messages and click **Set up encryption**. You can also click **Set up** on any encrypted message.
2. Choose a passphrase of at least 10 characters and type it twice. Click **Create keys**.
3. Save the **recovery key** that appears: copy it or click **Download**. Tick **I saved my recovery key somewhere safe**, then click **Done**.

You only enter the passphrase once on each device. Signing out locks your keys again.

## Encrypt a whole conversation
- **New private channel:** in **Create a channel**, choose **Private** and switch on **End-to-end encrypted**.
- **New direct or group message:** in **New message**, switch on **End-to-end encrypted**.
- **Existing conversation:** open the conversation menu (**⋯**) and click **Turn on encryption**. In channels, only channel owners and admins can do this. Earlier messages stay as they were.

Encrypted conversations show a green lock in the sidebar and an **Encrypted** label in the header.

## Turn encryption off
Open the conversation menu (**⋯**) and click **Turn off encryption**, then confirm. The same people who can turn it on can turn it off: channel owners and admins in channels, anyone in a direct or group message.
- New messages are no longer encrypted, so search, AI and integrations can read them again.
- Earlier encrypted messages stay encrypted. Only the people who hold the keys can read them.
- Everyone sees a line in the conversation saying you turned it off. You can turn it on again later.
- In a channel, encrypted drafts are discarded and encrypted messages that were scheduled are not sent.

## Encrypt a single message in a direct message
1. Open the direct or group message.
2. Click the arrow next to the **Send** button and tick **Encrypt this message**. The message box turns green and shows **Encrypted**. Untick it to send without encryption. Replies in a thread under an encrypted message are encrypted too.

## Unlock on a new device
- Open Messages and click **Unlock**, then enter your passphrase.
- Forgot it? Click **Forgot your passphrase? Use your recovery key**, enter the recovery key and choose a new passphrase.
- Lost both? Click **Lost both? Reset your keys**. You get new keys. Other members' apps share the conversation history with your new keys when they are online. Messages nobody can share again stay unreadable.

## Check who you are talking to
Open **Members** in an encrypted conversation. Each person shows a **safety code**. Your own code is on [Encryption](/messages/encryption).

1. Select **Verify** next to the person. Their code and yours are shown in full.
2. Compare both codes with them in person or on a call.
3. If they match, select **Codes match — mark as verified**. A **Verified** mark shows next to their name.

The mark is only for you: other people don't see who you verified. Select **Codes** next to a verified person to see the codes again or **Remove verification**.

If a person you verified gets a new key (they reset their keys, or an administrator revoked them), the mark changes to **Key changed** and the conversation shows a warning. Select **Compare codes**, check the new code with them, and mark them as verified again. Everyone in the conversation also sees a line in the timeline when someone's key changes.

If you reset your own keys, your verification marks are removed. Verify people again with your new key.

## Good to know
- Encrypted messages cannot be forwarded, and nothing can be forwarded into an encrypted conversation. You can schedule encrypted messages and set them to disappear. See [Schedule, forward and set messages to disappear](/guide/messages/schedule-forward-and-self-destructing-messages).
- Encrypted messages can't be found with search, summarized by AI, read by apps or integrations, or exported as text.
- Integrations (inbound webhooks and bots) can't post into an encrypted channel, and can't be set up to post there.
- Files sent in an encrypted message are encrypted too. They open from the message, not from the **Files** tab.
- Guests and external people can't join encrypted conversations yet.
- When someone leaves an encrypted conversation, the next message switches it to a new key. The person who left can't read anything new.
- On [Encryption](/messages/encryption) you can **Change passphrase**, create a **New recovery key** or **Lock this device**.
