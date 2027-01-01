---
title: Add a chat widget to your website
summary: Connect a website widget or live chat channel, paste the snippet on your site or app, choose the pages it shows on, pass in logged-in users and control it from your code.
order: 30
keywords: [widget, live chat, chat bubble, website chat, embed, snippet, office hours, offline message, page rules, javascript api, identify, logged-in users, identity verification, user hash, attributes, remove channel]
permissions: [support.inboxes.read, support.inboxes.manage, support.ai.configure]
mcp_tools: [support_channels_automation_get, support_channels_office_hours_update, support_channels_page_rules_update, support_channels_delete, support_channels_get, support_channels_create, support_channels_update, support_channels_widget_key_rotate, support_channels_identity_secret_remove]
related: [set-up-support-inboxes, let-the-ai-assistant-answer-customers, reply-to-support-conversations]
---

The website widget lets visitors start a conversation from any page of your website or app. Their messages arrive in your support inbox, and you answer them from [Inbox](/support).

## Before you start
- You need permission to manage support inboxes.
- Have an inbox ready. See [Set up support inboxes](/guide/support/set-up-support-inboxes).

## Connect the widget
1. Go to [Inboxes & channels](/support/channels) and open the **Channels** tab.
2. Click **Connect channel**.
3. Set **Type** to **Website widget** (or **Live chat**), pick the **Inbox** and enter a **Name**.
4. Under **Allowed sites**, list the https origins where the widget may appear, separated by commas (for example `https://example.com`).
5. Click **Connect**. The channel's page opens.

The **Channels** tab lists each channel on one line. Click a channel to open its page with the setup, appearance, automation and developer guide.

## Put it on your website
1. On the channel page, click **Copy snippet**.
2. Paste the snippet on every page of your site just before `</body>`. In a single-page app, paste it once in `index.html`.
3. Click **Test page** to try the widget before your visitors do. The test page also has buttons for the JavaScript commands below.

## Change how it looks
1. Click **Appearance** on the channel page.
2. Set the **Title**, **Welcome message**, **Brand colour** and **Position** (**Bottom right** or **Bottom left**). Leave **Brand colour** empty to use your organization's brand colour.
3. Turn on **Ask for an email** if visitors must leave an email before their first message.
4. Click **Done**. Changes are saved as you edit and show on the visitor's next page load.

## Choose the pages it shows on
1. Click **Appearance** on the channel page and go to **Page rules**.
2. Pick **Show on all pages**, **Show only on these pages** or **Show on all pages except these**.
3. Enter one path per line. `*` matches anything (for example `/dashboard/*`). Use `#/…` for hash routes. Query strings are ignored.
4. Type a path in **Try a path** to check whether the bubble shows there.

Page rules are checked again on every page change, also in single-page apps. **Allowed sites** is different: it decides which websites may load the chat at all.

## Logged-in users and extra details
When your app knows who is logged in, call `identify` after login. The chat then stops asking for a name and email, and your team sees the user id, the details and any `attributes` you send (plan, company, account id…) next to the conversation, under **From the app**.

```js
LogiqSupport("identify", {
  user_id: user.id,
  user_hash: user.supportUserHash, // when identity verification is on
  name: user.fullName,
  email: user.email,
  attributes: { plan: "Pro", company: "Acme" },
});
// When the user logs out:
LogiqSupport("logout");
```

`attributes` is flat JSON: up to 50 keys, text, numbers, true/false or empty.

## Turn on identity verification
Without verification, anyone could call `identify` with someone else's user id from the browser console. Agents see those users as **Unverified**.
1. On the channel page, go to **Developer guide** → **Identity verification** and click **Create secret**.
2. Copy the secret and store it on your server. It is shown only once.
3. On your server, compute `user_hash` = HMAC-SHA256 of the user id with the secret, as hex. The guide has examples for Node.js, PHP, Python and C#.
4. Send `user_hash` to the page and pass it to `identify`.

With verification on, an identity without a correct `user_hash` is rejected, and verified users see their conversation on every device. **New secret** replaces the secret at once; **Turn off** goes back to unverified identities.

## Control it from your code
The snippet defines `LogiqSupport(…)`, which you can call right away, even before the chat loads.
- `show` / `hide`: show or hide the bubble, whatever the page rules say. `auto` follows the page rules again.
- `open`, `close`, `toggle`: open or close the chat panel, for example from your own "Contact support" button.
- `on` / `off`: listen to the events `ready`, `open`, `close`, `unread` (number of unread replies) and `message` (a new reply).

The full reference is under **Developer guide** on the channel page.

## Set office hours
1. Click **Office hours** on the channel page.
2. Turn on **Use office hours**. When it is off, the chat is always online.
3. Use **Same as organization hours**, or set the hours for each day yourself, plus the **Time zone** and an **Offline message**.
4. Click **Done**.

The badge shows **Always online**, **Open now** or **Closed now**.

## Remove a channel
1. Open the channel and click **Remove**.
2. Confirm. The snippet stops working on every site where it is installed. Existing conversations stay in the inbox.

To stop it only for a while, turn off **Active** instead.

## Good to know
- Outside office hours the chat shows a "we'll reply by email" form, and the visitor must leave an email. Replies then go out by email when the inbox also has an email channel.
- Click **Edit** on the channel page to rename the channel or move it to another inbox.
- **Rotate key** gives the widget a new key. Update the snippet on your site afterwards.
- If **Allowed sites** is empty, the widget works on any site.
- The **AI answers** button lets the AI assistant answer visitors. See [Let the AI assistant answer customers](/guide/support/let-the-ai-assistant-answer-customers).
