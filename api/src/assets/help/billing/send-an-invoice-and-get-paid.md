---
title: Send an invoice and get paid
summary: E-mail an invoice to the customer, share an online payment link, send reminders and follow what is still due.
order: 30
keywords: [send invoice, email invoice, reminder, overdue, chase payment, pay online, collect, dunning]
permissions: [finance.invoices.send, finance.invoices.read, finance.payments.record]
mcp_tools: [finance_invoices_send, finance_invoices_remind, finance_payment_links_create, finance_invoices_read, finance_invoices_checkout, finance_invoice_reminders_list, finance_dunning_policies_list, finance_dunning_policies_create, finance_dunning_policies_update, finance_dunning_policies_delete]
related: [create-an-invoice, record-a-payment, share-a-payment-link, connect-a-payment-provider]
---

Once an invoice is ready, send it by e-mail. Customers can pay by bank transfer (you record the payment) or online through
your payment provider.

## Before you start
- You need permission to send invoices.
- For online payments, connect a payment provider first: see [Connect a payment provider](/guide/billing/connect-a-payment-provider).

## Send the invoice
1. Go to [Invoices](/billing/invoices) and open the invoice.
2. Click **Send**.
3. Check **To**. It is the customer's billing e-mail; add more addresses separated by commas.
4. Add an optional **Message** and click **Send**.

The **Sent** field on the **Overview** tab shows when it was sent. To send it again later, click **Send again**.

## Let the customer pay online
1. Open the invoice and click the **More actions** button (three dots).
2. Choose **Online payment link**. The link is copied to your clipboard and shown above the invoice.
3. Share the link with the customer. When they pay, the payment is added and the invoice is marked paid automatically
   (this needs the webhook of your provider connection, see [Connect a payment provider](/guide/billing/connect-a-payment-provider)).

## Send a reminder
Open an unpaid invoice, click the **More actions** button and choose **Send reminder**.

## Follow up on what is due
- In [Invoices](/billing/invoices), click the **Open**, **Overdue** or **Partially paid** counters to filter the list.
- The [Billing dashboard](/billing) shows **Outstanding**, **Overdue** and the receivables aging.
- On each invoice, the cards at the top show **Total**, **Paid**, **Credited** and **Amount due**.

## Good to know
- Sending a draft finalizes it first: it gets its number and can no longer be edited.
- A draft that needs approval cannot be sent until it is approved.
- Only unpaid invoices get reminders and online payment links.
