---
title: Set up a customer billing profile
summary: Add the legal name, billing e-mail, VAT number, currency and payment terms you invoice a CRM company with.
order: 20
keywords: [customer, billing details, billing address, vat number, payment terms, legal name, client, billing e-mail]
permissions: [finance.billing_profiles.manage, finance.invoices.read]
mcp_tools: [finance_billing_profiles_manage, finance_billing_profiles_suggest, finance_billing_profiles_read, finance_billing_profiles_get, finance_billing_profiles_update]
related: [create-an-invoice, set-up-tax-rates, set-up-a-recurring-subscription]
---

A billing profile is the customer you invoice. It belongs to a company in the CRM and holds everything that appears on
its invoices. Each company has one billing profile.

## Before you start
- You need permission to manage billing profiles.
- The company must exist in [Companies](/crm/companies).

## Steps
1. Go to [Customer billing](/billing/customers) and click **New billing profile**.
2. In **Company (CRM)**, pick the company. Its legal name, e-mail, VAT number, currency and address are filled in from
   the CRM. If the company already has a profile, you see "This company already has a billing profile" with a link to it.
3. Check or fill in:
   - **Legal name** and **Billing e-mail** (invoices are sent here by default).
   - **VAT number**, **Tax ID**, **Currency** and **Payment terms (days)**.
   - **Address**, **Postal code**, **City** and **Country**.
   - **Tax exempt** or **EU reverse charge** if the customer is invoiced without VAT.
   - **Internal notes** (not shown to the customer).
4. Click **Create profile**.

You can also start from the company page in the CRM: the **Billing** panel shows **Create billing profile** when the
company has none.

## Change a profile
Open the customer in [Customer billing](/billing/customers) and click **Edit**. Changes save as you type and apply to new
invoices. Invoices already issued keep the details they were issued with.

## What the customer page shows
- **Outstanding**, **Invoiced (lifetime)**, **Paid (lifetime)** and **Payment terms**.
- **Recent invoices**, **Subscriptions** and, if you can read payments, **Payment history**.
- Click **New invoice** to start an invoice for this customer.
