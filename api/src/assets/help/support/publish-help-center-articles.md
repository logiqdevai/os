---
title: Publish help center articles for your customers
summary: Write self-service articles for your own customers, and choose whether they appear on your public help center, in the client portal or only for your agents.
order: 110
keywords: [knowledge base, help center, faq, self service, customer articles, public articles, kb, documentation for clients, delete article, restore article, trash]
permissions: [support.knowledge.read, support.knowledge.create, support.knowledge.update, support.knowledge.publish, support.knowledge.archive, support.knowledge.delete, support.trash.manage]
mcp_tools: [support_knowledge_read, support_knowledge_search, support_knowledge_get, support_knowledge_create, support_knowledge_publish, support_trash_list, support_trash_restore, support_knowledge_update, support_knowledge_submit_review, support_knowledge_unpublish, support_knowledge_archive, support_knowledge_unarchive, support_knowledge_delete, support_knowledge_version_get, support_knowledge_version_restore, support_knowledge_categories_list, support_knowledge_categories_create, support_knowledge_categories_reorder, support_knowledge_categories_update, support_knowledge_categories_archive, support_knowledge_categories_unarchive]
related: [let-the-ai-assistant-answer-customers, add-a-chat-widget-to-your-website, reply-to-support-conversations, restore-from-the-trash]
---

The help center is the knowledge base your organization runs for its own customers. Articles answer common questions so customers can help themselves, and the support AI assistant uses them to answer.

> This is not the Guide you are reading now. The Guide explains how to use Logiqdev OS. The help center holds the articles you write for your customers.

## Before you start
- You need permission to create help center articles. Publishing, archiving and deleting each need their own permission.

## Write an article
1. Go to [Articles](/support/knowledge) and click **New article**, or open [New article](/support/knowledge/new).
2. Enter a **Title**, a one-line **Summary** (shown in search results) and the **Content**. Type `#` for a heading and `-` for a list.
3. Click **Create draft**. Drafts are visible only to your team.
4. On the right, set:
   - **Category** — group the article by topic.
   - **Project (optional)** — for help about one client project. The AI assistant then uses the article only in conversations from that project's inbox. Leave it empty for articles that apply to every customer.
   - **Visibility** — **Public help center**, **Clients only (portal)** or **Internal (agents)**.
   - **Show in FAQ** — feature it in the FAQ.
   - **Keywords** — comma-separated words that help search and reply suggestions.
5. Use **Preview** to see how it reads.

After the draft is created, changes save as you type. Add a **Change note** to describe what changed; it is saved with the next version.

## Review and publish
1. If someone should check the article first, click **Send for review**. Its status becomes **In review**.
2. Click **Publish** to make it live. Click **Unpublish** to take it down again.

## Where customers see it
- **Public help center** articles are public web pages at `/help/<your organization>/articles/<article>`. No sign-in is needed. The website chat widget and AI answers link to them.
- **Clients only (portal)** articles appear in the help section of the client portal.
- **Internal (agents)** articles are only for your team.

Readers can answer **Was this article helpful?**. The **Feedback** section of the article shows its views and how many found it helpful.

## Organize categories
1. On [Articles](/support/knowledge), click **Category** to add a category.
2. Click **Categories** to change the order. Drag the rows, or focus a row and press **Alt+↑** / **Alt+↓**. The same order is used in the help center and the portal.

## Good to know
- Published articles are found by meaning, not only by their words. **Draft with AI**, the support AI assistant and **Ask AI** match a question such as "my receipts go to an old colleague" to an article about changing the billing email. This needs your organization's OpenAI key in [Integrations](/admin/integrations); without it they match words only. An article is indexed as soon as it is published or edited. Unpublished, archived and deleted articles are never used.
- The **Versions** section keeps every published version of the article.
- Archive an article to hide it and keep its history. To bring it back, set the list filter to **Archived**, open the article and click **Restore**: it comes back as a draft, so publish it again to show it in the help center. The bin button moves it to the trash: it leaves the help center, the portal and the AI assistant at once. You can restore it from [Support trash](/support/trash) until the trash period ends; then it is deleted permanently with all its versions. Deleting from the trash right away needs permission to manage the Support trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Filter the list by **Status**, **Visibility**, **Category** and **Active** / **Archived**, or search it.
- In **Categories**, the archive button archives an empty category. Archived categories are listed under **Archived** with **Restore**.
