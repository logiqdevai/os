---
title: Share a payment link
summary: Create a link that collects a deposit or a one-off amount by card through your payment provider.
order: 50
keywords: [payment link, deposit, checkout, pay by card, stripe link, one-off payment, prepayment]
permissions: [finance.payment_links.manage, finance.payments.read, finance.invoices.send]
mcp_tools: [finance_payment_links_create, finance_payment_links_list, finance_payment_links_disable]
related: [connect-a-payment-provider, send-an-invoice-and-get-paid]
---

Payment links let a customer pay without an invoice first, for example a project deposit. To collect an existing
invoice online, use **Online payment link** on the invoice instead (see [Send an invoice and get paid](/guide/billing/send-an-invoice-and-get-paid)).

## Before you start
- You need permission to manage payment links.
- A payment provider must be connected: see [Connect a payment provider](/guide/billing/connect-a-payment-provider).

## Steps
1. Go to [Payment links](/billing/links) and click **New payment link**.
2. Fill in **Title** (for example "Project deposit"), **Amount** and **Currency**.
3. Optional: set **Max uses** (empty = unlimited) and a **Description**.
4. Click **Create link**. The link is copied to your clipboard.
5. Send the link to your customer.

## Manage links
- The list shows each link's amount, **Uses**, **Expires** date and status.
- Click the copy icon to copy an active link again.
- Click **Disable** to stop a link from accepting payments.

## Good to know
- Links created from an invoice also appear in this list, marked with the invoice number.
- Voiding an invoice or marking it uncollectible disables its active payment links.
