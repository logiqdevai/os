---
title: Set up SLA policies
summary: Set first response, next response and resolution targets per priority, so every ticket shows when it is due and when it breaches.
order: 70
keywords: [sla, service level, response time, resolution time, targets, breach, at risk, business hours, archive policy, restore policy]
permissions: [support.sla_policies.manage, support.tickets.read]
mcp_tools: [support_sla_policies_list, support_sla_policies_get, support_sla_policies_create, support_sla_policies_update, support_sla_policies_archive, support_sla_policies_restore]
related: [create-and-manage-support-tickets, customize-ticket-statuses-and-categories, measure-support-performance-and-satisfaction]
---

An SLA policy sets how fast your team must respond to and resolve tickets, by priority. Timers start when a ticket is created and pause while it waits on the customer.

## Before you start
- You need permission to manage SLA policies. Anyone who can view tickets can see the policies.

## Steps
1. Go to [SLA policies](/support/sla) and click **New policy**.
2. Enter a **Name** and an optional **Description**.
3. For each **Priority**, enter the **First response**, **Next response** and **Resolution** targets in minutes (60 = 1 hour, 1440 = 1 day). Leave a field empty to not track that metric.
4. Set **At risk at (%)**: the share of the time after which a ticket is flagged as at risk.
5. Turn on **Business hours only** to count only your organization's working hours.
6. Turn on **Default policy** if this policy should apply when nothing else matches.
7. Click **Create policy**.

To change a policy, click **Edit**. Changes are saved as you edit.

## Good to know
- Ticket statuses can pause SLA timers. Set this with **Pauses SLA** on the **Statuses** tab of [Support settings](/support/settings).
- You can also choose the **Default SLA policy** on the **General** tab of [Support settings](/support/settings).
- On a ticket, the **SLA** section shows each timer as running, **Paused**, **Met** or **Breached**.
- When you archive a policy, new tickets stop using it. Running timers keep their targets. To use it again, switch the list from **Active** to **Archived** and click **Restore** on the policy.
- To act on an SLA risk automatically, build a workflow with a Support trigger. See [Create a workflow](/guide/automation/create-a-workflow).
