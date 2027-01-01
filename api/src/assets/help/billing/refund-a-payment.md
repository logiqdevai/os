---
title: Refund a payment
summary: Give money back to a customer, in full or in part, through your payment provider or as a manual refund.
order: 80
keywords: [refund, money back, chargeback, return payment, partial refund, reverse payment]
permissions: [finance.payments.refund, finance.refunds.approve, finance.payments.read]
mcp_tools: [finance_payments_refund, finance_approvals_read, finance_refunds_list, finance_refunds_approve, finance_refunds_reject]
related: [record-a-payment, issue-a-credit-note, approve-invoices-and-refunds]
---

Refunds start from the payment, not from the invoice.

## Before you start
- You need permission to refund payments.
- The payment must have succeeded and still have a refundable amount.

## Steps
1. Go to [Payments](/billing/payments) and open the payment (or open it from the invoice's **Payments** tab).
2. Click **Refund**.
3. Check the **Amount**. It starts at the refundable amount; lower it for a partial refund.
4. Enter a **Reason** and click **Refund**.

For a payment made through Stripe or another provider, the refund is sent to that provider. For a manual payment, the
refund records money you paid back yourself.

## When a refund needs approval
If your organization has an approval rule for refunds, the refund waits as **Pending**. It appears in the **Refunds** tab
of [Payments](/billing/payments) and in [Approvals](/billing/approvals), where an approver clicks **Approve** or **Reject**.
You cannot approve your own refund.

## Good to know
- The payment's **Refunds** section lists every refund with its status.
- Refunds are reflected on the invoice: a fully refunded invoice shows **Refunded**.
