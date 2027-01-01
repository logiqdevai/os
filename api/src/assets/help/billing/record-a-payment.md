---
title: Record a payment
summary: Add a bank transfer, cash or card payment you received outside a payment provider and apply it to an invoice.
order: 40
keywords: [payment received, bank transfer, mark as paid, cash, partial payment, allocate payment, unallocated]
permissions: [finance.payments.record, finance.payments.read]
mcp_tools: [finance_payments_record, finance_payments_read, finance_invoices_record_payment, finance_payments_get, finance_payment_receipts_get, finance_payments_allocate]
related: [send-an-invoice-and-get-paid, refund-a-payment, create-an-invoice]
---

Payments made online through your payment provider are added automatically. Record a payment yourself when the customer
pays by bank transfer, cash, check or another way.

## Before you start
- You need permission to record payments.

## Record a payment from the invoice
1. Go to [Invoices](/billing/invoices) and open the unpaid invoice.
2. Click **Record payment** (or open the **Payments** tab and click **Add payment**).
3. The **Amount** is the amount due. Change it for a partial payment.
4. Fill in **Received on**, **Method** (for example **Bank transfer**, **Card**, **Cash**), **Bank / processing fee** and
   **Reference**.
5. Click **Record payment**.

The invoice becomes **Paid**, or **Partially paid** if money is still due.

## Record a payment without opening the invoice
1. Go to [Payments](/billing/payments) and click **Record payment**.
2. Pick the **Customer**.
3. In **Apply to invoice**, pick one of the customer's open invoices, or keep **Not applied (unallocated)**.
4. Fill in the amount, date, method, fee and reference, then click **Record payment**.

## Good to know
- If the payment is larger than the amount due, only the amount due is applied to the invoice.
- [Payments](/billing/payments) shows totals received, fees and refunds for the current filters. Open a payment to see
  which invoices it was applied to.
- To give money back, see [Refund a payment](/guide/billing/refund-a-payment).
