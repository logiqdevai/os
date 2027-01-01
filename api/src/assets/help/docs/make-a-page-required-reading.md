---
title: Make a page required reading
summary: Ask readers to confirm they have read a policy or procedure, set a review cycle and track who has acknowledged it.
order: 50
keywords: [acknowledge, acknowledgement, required reading, policy, read confirmation, review date, compliance, analytics]
permissions: [docs.pages.update, docs.analytics.read]
mcp_tools: [docs_pages_update, docs_pages_reacknowledge, docs_pages_acknowledge, docs_pages_acknowledgements_list, docs_pages_acknowledgements_request, docs_pages_review]
related: [write-a-docs-page, docs-version-history-and-comments]
---

Use required reading for policies and procedures everyone must know. Readers see a banner asking them to confirm, and
you can see how many have done so. A review cycle reminds owners to keep the page up to date.

## Before you start
- You need permission to edit pages (`docs.pages.update`) and **Can edit** access to the page.
- Asking readers to confirm again needs **Can manage** access to the page.

## Steps
1. Open the page.
2. In the properties under the title, turn on **Required reading**.
3. Optionally set **Review every** to a number of days, for example `365` for a yearly policy review.
4. Optionally set **Type** to **Policy** or **Procedure** so the page is counted as such in analytics.

## What readers see
- Readers get the banner **Please read this page and confirm** and click **I have read this**.
- After confirming they see **You confirmed you read this page** with the date.
- Pages waiting for them are listed under **Required reading** on [Docs](/docs).

## After a big change
When you change the page in a way everyone must know, click **Ask readers to confirm again** next to **Required reading**.
Everyone has to confirm the new version.

## Track progress
- Pages past their review date are listed under **Reviews due** on [Docs](/docs).
- [Analytics](/docs/analytics) shows **Review overdue** and **Acknowledged** (the share of required readings confirmed), plus views, most read pages and searches with no results. This needs permission to read Docs analytics (`docs.analytics.read`).
