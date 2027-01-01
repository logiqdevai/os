---
title: Measure support performance and satisfaction
summary: Ask customers to rate resolved tickets and conversations (CSAT), and follow volume, response times, SLA compliance and ratings in Support analytics.
order: 90
keywords: [csat, satisfaction survey, rating, feedback, support analytics, reports, response time, sla compliance, agent performance]
permissions: [support.settings.manage, support.analytics.read, support.csat.read]
mcp_tools: [support_analytics_read, support_csat_summary, support_csat_ratings_list, support_settings_get, support_settings_update]
related: [set-up-sla-policies, reply-to-support-conversations, create-and-manage-support-tickets]
---

After a ticket or conversation is resolved, Logiqdev OS can ask the customer to rate the help they got. The ratings, together with volume and response times, show up in Support analytics.

## Before you start
- Turning on ratings needs permission to manage support settings.
- Viewing analytics needs permission to read support analytics.

## Turn on satisfaction ratings
1. Go to [Support settings](/support/settings) and open the **Satisfaction** tab.
2. Turn on **Ask clients to rate resolved tickets and conversations**.
3. Choose the **Scale**: **1–5 stars** or **Thumbs up / down**.
4. Set **Send after (minutes)**: how long after resolving the request goes out.
5. Optionally set **Follow up at or below**, so low ratings get a follow-up.
6. Write the **Question** and the **Thank-you message**.

Changes are saved as you edit.

## See the results
1. Go to [Analytics](/support/analytics).
2. Pick an inbox (or **All inboxes**) and a period: **Last 7 days**, **Last 30 days** or **Last 90 days**.
3. Read the key figures: **Tickets created**, **Tickets resolved**, **First response (median)**, **Resolution (median)**, **SLA compliance** and **CSAT**.
4. Scroll down for **Volume** per day, **SLA by metric**, **Open backlog by priority**, **Where tickets come from**, **Categories**, **Customer satisfaction** and the **Agents** table (assigned, resolved and median first response per person).

## Good to know
- The customer rates through the link in the resolution email, or from the client portal.
- A rating with a comment also shows in the **Satisfaction** section of the conversation's details panel.
- Analytics only cover the inboxes and teams you can see.
