---
title: Connect payments (Stripe or Viva Wallet)
summary: Connect your Stripe or Viva Wallet account so clients can pay invoices by card, in test or live mode.
order: 40
keywords: [stripe, viva wallet, viva, payments, card payments, online payment, checkout, payment gateway, test mode, pay invoice]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [manage-an-integration, connect-email]
---

Card payments go through your organization's own payment account. You can connect several accounts, for example a test and a live one, or one per branch.

## Before you start
You need permission to manage integrations, and access to your Stripe or Viva Wallet dashboard.

## Connect Stripe
1. Go to [Integrations](/admin/integrations), pick the **Payments** tab, and click **Connect** on **Stripe**.
2. Enter a **Name** and pick the **Mode**: **Test** or **Live**.
3. Paste the **Secret key** (`sk_test_…` or `sk_live_…`) and the **Webhook signing secret** (`whsec_…`).
4. Paste the **Publishable key** (`pk_…`). It is not a secret; it is shown in the checkout.
5. Optionally set a **Statement descriptor**.
6. Leave **Use as the default Payments connection** as it is (your first Payments connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**.
7. Open the connection and copy the **Webhook URL** into your Stripe dashboard.

## Connect Viva Wallet
1. Go to [Integrations](/admin/integrations), pick the **Payments** tab, and click **Connect** on **Viva Wallet**.
2. Enter a **Name** and pick the **Mode**.
3. Enter the **Client ID**, **Client secret** and **API key**.
4. Enter the **Merchant ID** and **Source code**.
5. Leave **Use as the default Payments connection** as it is (your first Payments connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**.
6. Open the connection and copy the **Webhook URL** into your Viva Wallet account.

## Good to know
- Test connections show a **Test** badge. Use them to try the payment flow without real charges, then connect a live account and make it the default.
- To use a payment account only for one branch, open it and set **Used by** to that branch. See [Manage an integration](/guide/ai-and-integrations/manage-an-integration).
