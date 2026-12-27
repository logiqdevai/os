---
title: Issue an invoice to a lead
summary: Invoices go to a company's billing profile, so convert the lead to a company first, then invoice the company.
order: 15
keywords: [bill a lead, charge a prospect, invoice lead, invoice prospect, bill new customer, invoice before deal]
permissions: [crm.leads.convert, crm.companies.create, finance.billing_profiles.manage, finance.invoices.create]
mcp_tools: [crm_leads_convert, finance_billing_profiles_manage, finance_invoices_create]
related: [convert-a-lead, create-an-invoice, invoice-from-proposal]
---

You cannot invoice a lead directly. Every invoice is issued to a customer's billing profile, and a billing profile
belongs to a CRM company. So the path is: convert the lead into a company (with a billing profile), then create the
invoice for that company.

## Before you start
- You need permission to convert leads and to create companies.
- You need permission to manage billing profiles and to create invoices.

## Steps
1. Go to [Leads](/crm/leads) and open the lead.
2. Click **Convert**.
3. In **Company**, choose **Create new** (or **Link existing** if the company is already in the CRM).
4. Turn on **Billing profile**. It is filled in from the company's CRM details, ready for invoicing.
5. Turn the **Deal** switch off if there is no sale to track, or keep it on. Then click **Convert lead**.
6. Open the company. If you created a deal, the deal page opens first: click its company name, or go to [Companies](/crm/companies) and open the company.
7. In the **Billing** panel, click **Open**. This is the customer's page in [Customer billing](/billing/customers).
8. Click **New invoice**. The customer is already filled in.
9. Add the lines and finish the invoice as described in [Create an invoice](/guide/billing/create-an-invoice).

## If you already converted the lead without a billing profile
1. Open the company in [Companies](/crm/companies).
2. In the **Billing** panel, click **Create billing profile**, check the details and save.
3. Continue from step 7 above.

You can also start from [Invoices](/billing/invoices): click **New invoice** and pick the company in **Customer**. Only
companies with a billing profile appear there.

## Good to know
- If you sent the lead a proposal first, pick it in **From proposal** on the new invoice to copy its lines. See [Invoice from a proposal](/guide/proposals/invoice-from-proposal).
- The billing profile holds the legal name, billing email, address, tax details, currency and payment terms. Check them before you send the first invoice.
