---
title: Approve invoices and refunds
summary: Review and approve invoices and refunds that need a second person before they go out.
order: 130
keywords: [approval, approve invoice, four eyes, separation of duties, pending approval, reject invoice, approve refund]
permissions: [finance.invoices.approve, finance.refunds.approve, finance.adjustments.approve]
mcp_tools: [finance_approvals_read, finance_invoices_approve, finance_invoices_reject, finance_refunds_approve, finance_refunds_reject, finance_approval_rules_list, finance_approval_rules_create, finance_approval_rules_update, finance_approval_rules_delete]
related: [create-an-invoice, refund-a-payment]
---

When your organization has approval rules, invoices and refunds above a set amount wait for an approver before they can
be sent or paid out. Approvers never approve their own items.

## Before you start
- You need permission to approve invoices or to approve refunds.

## Approve from the queue
1. Go to [Approvals](/billing/approvals). It lists **Invoices** and **Refunds** waiting for you.
2. Click an item to open it, or click **Approve** in the list. Refunds also have **Reject**.
3. Items you created show **Created by you** and must be approved by someone else.

## Approve or reject on the invoice
1. Open the draft invoice. A banner shows "Needs approval under …" and the rule's name.
2. Click **Approve**. When the rule has several steps, the invoice moves to the next step; after the last step it is
   finalized and gets its number.
3. To reject, click the **More actions** button (three dots), choose **Reject approval** and enter a **Reason**.

The invoice's **Activity** tab shows each approval step and decision.

## Good to know
- Approvers get a notification that links to the item when a refund waits for them and when an invoice moves to their
  approval step. A step that names a member asks only that member; a step without one asks everyone who may approve.
- Editing a draft after approval cancels the approval; it has to be approved again.
