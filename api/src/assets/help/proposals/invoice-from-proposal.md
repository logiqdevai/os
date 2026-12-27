---
title: Invoice a customer from a proposal
summary: Recipe - create an invoice whose lines are copied from a proposal, and keep the invoice linked to it.
order: 90
keywords: [proposal to invoice, bill accepted proposal, invoice from quote, deposit invoice]
permissions: [finance.invoices.create, proposals.proposals.read]
mcp_tools: [finance_invoice_proposal_sources_read, finance_invoices_create]
related: [create-an-invoice, invoice-an-accepted-proposal, invoice-a-lead, proposal-pricing-and-payments]
---

An invoice can start from a proposal of the same customer. Its lines are copied and you can edit them freely.

## Before you start
- You need permission to create invoices.
- The customer company needs a billing profile. If it has none, open the company in [Companies](/crm/companies) and click **Create billing profile** in the **Billing** panel.

## Steps
1. Go to [Invoices](/billing/invoices) and click **New invoice**.
2. Pick the **Customer**.
3. In **From proposal**, choose the proposal. Sent, viewed, approved and accepted proposals of this customer are listed.
4. The lines are filled in from the proposal. Edit them, for example to bill only a deposit.
5. Finish the invoice as described in [Create an invoice](/guide/billing/create-an-invoice).

## Good to know
- The invoice stays linked to the proposal. If the proposal already has invoices, you see a warning with the count.
- Recurring items are better billed with a subscription.
