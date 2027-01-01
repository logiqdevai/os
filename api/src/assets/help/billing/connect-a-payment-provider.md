---
title: Connect a payment provider (Stripe or Viva Wallet)
summary: Connect your own Stripe account to collect card payments, or connect Viva Wallet from Integrations.
order: 60
keywords: [stripe, viva wallet, card payments, payment gateway, webhook, api key, online payments, connect stripe]
permissions: [finance.payment_providers.manage, organizations.integrations.read, organizations.integrations.manage]
mcp_tools: [finance_payment_providers_read, finance_payment_providers_get, finance_payment_providers_update, finance_payment_providers_verify]
related: [share-a-payment-link, send-an-invoice-and-get-paid]
---

Logiqdev OS uses your own payment provider account. Without a provider, customers pay by bank transfer and you
[record payments](/guide/billing/record-a-payment) by hand.

## Before you start
- You need permission to manage payment providers.
- Have your Stripe **Secret key** ready (from Stripe → Developers → API keys). Test keys (`sk_test_…`) create a
  test-mode connection.

## Connect Stripe
1. Go to [Payment providers](/billing/providers) and click **Connect Stripe**.
2. Fill in **Name**, **Secret key** and, if you have it, **Publishable key**.
3. In **Currencies**, list the currencies this account collects (for example `EUR, USD`), or leave it empty for all.
4. Keep **Default connection** on if this is your main account.
5. Click **Verify and connect**. The keys are checked with Stripe and stored encrypted. They are never shown again.

## Add the webhook
Stripe has to tell Logiqdev OS when a customer pays, so invoices are marked paid automatically.
1. On the connection card, copy the **Webhook endpoint** URL.
2. In Stripe, go to Developers → Webhooks and add an endpoint with that URL.
3. Copy the webhook signing secret (`whsec_…`) from Stripe and add it to the connection as **Webhook signing secret**.

## Connect Viva Wallet
Viva Wallet is connected from [Integrations](/admin/integrations): click **Manage in Integrations** on the
[Payment providers](/billing/providers) page, then **Connect** on Viva Wallet. You need permission to manage integrations.

## Check or remove a connection
- Click **Test connection** to check the keys again. Errors are shown on the card.
- Click **Disconnect** to remove it. Past payments stay linked. Active subscriptions or saved cards on the account block
  disconnecting.
- Several accounts can be connected and routed by currency.
