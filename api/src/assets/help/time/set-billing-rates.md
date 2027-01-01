---
title: Set billing and cost rates
summary: Set the hourly price you charge and the hourly cost of your people, for the organization, a project or a person.
order: 50
keywords: [hourly rate, archive rate, restore rate, billing rate, cost rate, price per hour, rate card, charge out rate]
permissions: [time.rates.manage, time.rates.read]
mcp_tools: [time_rates_list, time_rates_resolve, time_rates_get, time_rates_create, time_rates_update, time_rates_archive, time_rates_restore]
related: [bill-tracked-time-to-a-client, see-project-profitability]
---

Rates value billable time (billing rate) and calculate what time costs you (cost rate). The rate is copied onto each time
entry when it is saved.

## Before you start
- You need permission to manage rates.

## Steps
1. Go to [Billing rates](/time/rates) and click **New rate**.
2. Pick the **Kind**: **Billing rate** or **Cost rate**.
3. Pick what it **Applies to**: **Organization default**, **Project**, **Member**, **Member on a project** or
   **Product / service**, then pick the **Project**, **Member** or **Product / service**. Product rates are billing rates
   only and need permission to read the product catalog.
4. Optional: pick an **Activity**.
5. Fill in **Hourly rate**, **Currency**, **Valid from** and optionally **Valid to** and a **Name**.
6. Click **Create rate**.

## Which rate wins
The most specific rate is used: member on a project, then project, then member, then product / service, then the
organization default. A product / service rate applies to time on projects whose billing settings use that product as
their default product.

## Good to know
- Start with an organization default. Billable time without a rate is valued at 0.
- A rate that was already used can't change its price. End-date it with **Valid to** and create a new rate.
- **Archive** stops a rate from applying to new entries. Entries already priced keep their rate.
- To bring an archived rate back, choose **Archived** in the status filter, open the row's actions menu and choose
  **Restore**. A rate can't be restored while another live rate covers the same target and dates: end-date that one
  first.
