---
title: Manage encryption for your organization
summary: Allow end-to-end encrypted conversations, choose where they can be used, and revoke a person's keys.
order: 125
keywords: [encryption policy, e2ee admin, revoke keys, lost device, offboarding, encrypted channels]
permissions: [messaging.encryption.manage, messaging.settings.manage]
mcp_tools: [messaging_encryption_setup_list, messaging_encryption_keys_revoke]
related: [use-end-to-end-encrypted-messages, configure-messaging-settings, report-and-moderate-messages]
---

Administrators decide whether people may create end-to-end encrypted conversations. They can't read encrypted messages and can't recover anyone's keys.

## Before you start
- You need permission to manage encryption. Changing the policy also needs permission to manage messaging settings.

## Turn encrypted conversations on or off
1. Go to [Encryption](/messages/admin/encryption) in the Messages admin.
2. Switch **Allow end-to-end encrypted conversations** on or off.
3. Under **Where encryption can be used**, tick the kinds of conversations: **Private channels**, **Project channels**, **Direct messages**, **Group messages**. Public channels are never encrypted.

Turning it off only stops new encrypted conversations. Existing ones stay encrypted and their members can still read them.

## Revoke a person's keys
Use this when someone loses a device or leaves the company.
1. On [Encryption](/messages/admin/encryption), find the person under **People**.
2. Click **Revoke** and confirm.

Their conversations switch to new keys the next time someone writes. If they set up new keys, other members' apps share the history with them again.

## Good to know
- The list shows who has set up keys and when. It never shows keys or messages.
- Every policy change and revoke is recorded in the audit log.
- Reports about encrypted messages show the text only if the reporter chose to share it. A **signature verified** note means it is exactly what the sender wrote. See [Report and moderate messages](/guide/messages/report-and-moderate-messages).
