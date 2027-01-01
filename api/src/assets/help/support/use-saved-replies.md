---
title: Use saved replies
summary: Save answers you send often, with placeholders and a /shortcut, and insert them into any conversation or ticket.
order: 80
keywords: [canned response, macro, saved reply, template reply, shortcut, snippet, placeholder, delete saved reply, trash]
permissions: [support.conversations.reply, support.canned_responses.manage, support.trash.manage]
mcp_tools: [support_trash_list, support_trash_restore, support_canned_responses_list, support_canned_responses_get, support_canned_responses_create, support_canned_responses_update, support_canned_responses_delete, support_canned_responses_render]
related: [reply-to-support-conversations, create-and-manage-support-tickets, restore-from-the-trash]
---

Saved replies are reusable answers. They can include placeholders such as `{{customer.first_name}}` or `{{ticket.reference}}`, which are filled in for the conversation or ticket you are answering.

## Before you start
- Anyone who can reply to conversations can create personal saved replies.
- Sharing a reply with everyone needs permission to manage saved replies.

## Create a saved reply
1. Go to [Saved replies](/support/macros) and click **New reply**.
2. Enter a **Name**, a **Shortcut** (for example `/refund`) and an optional **Category**.
3. Choose **Shared with**: **Everyone** or **Only me**.
4. Write the **Reply**. Use placeholders like `{{customer.first_name}}`.
5. Click **Create**.

You can also save text you just wrote: in the composer, open **Saved replies** and click **Save text as reply**.

## Insert a saved reply
- In the composer, click **Saved replies**, search and pick one. The placeholders are filled in.
- Or type the shortcut at the end of your text, for example `/refund`, and press **Tab**.

## Good to know
- To edit a reply, click **Edit** on [Saved replies](/support/macros). Changes save as you type.
- **Move to trash** removes the reply from the composer for everyone it was shared with. People who can manage shared replies can restore it from [Support trash](/support/trash) until the trash period ends; then it is deleted permanently. Its shortcut stays taken while it is in the trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Click **Manage** in the composer's saved replies list to jump to the saved replies page.
