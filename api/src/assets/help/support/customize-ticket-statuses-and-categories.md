---
title: Customize ticket statuses, categories and support settings
summary: Set the ticket prefix, default inbox and SLA, auto-close rules, and the statuses and categories your tickets use.
order: 130
keywords: [support settings, ticket status, ticket category, ticket prefix, auto close, reopen, pause sla, default inbox, archive status, restore status, inactive tickets, inactivity]
permissions: [support.settings.manage]
mcp_tools: [support_ticket_statuses_list, support_ticket_statuses_create, support_ticket_statuses_reorder, support_ticket_statuses_update, support_ticket_statuses_archive, support_ticket_statuses_restore, support_ticket_categories_list, support_ticket_categories_create, support_ticket_categories_update, support_ticket_categories_archive, support_ticket_categories_restore]
related: [create-and-manage-support-tickets, set-up-sla-policies, set-up-support-inboxes]
---

Support settings control how tickets are numbered, which statuses and categories they use, and when resolved tickets close.

## Before you start
- You need permission to manage support settings.

## General settings
1. Go to [Support settings](/support/settings). The **General** tab opens first.
2. Set:
   - **Ticket prefix** — the start of every ticket reference, for example `SUP`.
   - **Default inbox** and **Default SLA policy** — used when nothing else is chosen.
   - **Close resolved tickets after (days)** — empty means never.
   - **Clients may reopen within (days)** — a customer reply reopens a resolved ticket only within this many days of resolution. A later reply reopens the conversation only: the ticket stays resolved and an internal note in the conversation says so. Empty means always.
   - **Flag tickets inactive after (hours)** — an open ticket with no reply and no status change for that many hours is marked inactive, its assignee gets a reminder, and the **Ticket inactive** automation trigger fires once. The next reply or status change clears it. Empty turns it off.
   - **Default email signature** — added below email replies from inboxes that have no signature of their own. Plain text or HTML.

Changes are saved as you edit.

## Ticket statuses
1. Open the **Statuses** tab.
2. Type a **New status name**, pick the category it belongs to (**New**, **Open**, **Waiting on customer**, **On hold**, **Resolved** or **Closed**) and click **Add**.
3. Turn on **Pauses SLA** for statuses where the clock should stop, for example while you wait on the customer.
4. To remove a status, click its archive button. If tickets use it, pick a replacement status first.

## Ticket categories
1. Open the **Categories** tab.
2. Type a **New category name**, optionally pick a default priority, and click **Add**.

Categories route tickets and power the reports in [Analytics](/support/analytics).

## Good to know
- The **Satisfaction** tab holds the customer rating settings. See [Measure support performance and satisfaction](/guide/support/measure-support-performance-and-satisfaction).
- The default status can't be archived.
- The **AI** tab (needs **support.ai.configure**) holds the AI settings. See [Let the AI assistant answer customers](/guide/support/let-the-ai-assistant-answer-customers).
- Archived statuses and categories are listed greyed out under **Archived** at the bottom of their tab. Click **Restore** to use one again. Tickets that moved to a replacement status when you archived it stay where they are.
