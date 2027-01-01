---
title: Submit an expense claim
summary: Claim back money you spent for work, with one line per receipt and a photo or PDF of each receipt, and send it for approval.
order: 40
keywords: [expense claim, reimbursement, out of pocket, travel expenses, receipts, claim back, expense report, upload receipt, receipt photo, attach receipt]
permissions: [finance.expense_claims.create_own, finance.expense_claims.read_own]
mcp_tools: [finance_expense_claims_create, finance_expense_claims_read, finance_expense_claims_get, finance_expense_claims_receipt_set, finance_expense_claims_receipt_remove, finance_expense_claims_receipt_url, finance_expense_claims_update, finance_expense_claims_submit]
related: [approve-and-reimburse-an-expense-claim]
---

An expense claim collects the out-of-pocket costs you want reimbursed, for example a client visit.

## Before you start
- You need permission to create your own expense claims.

## Steps
1. Go to [Expense claims](/expenses/claims) and click **New claim**.
2. Fill in a **Title** (for example "Client visit Thessaloniki") and the **Currency**.
3. For each receipt, fill in **Date**, **Merchant**, **Amount**, **VAT**, **Description** and **Category**. Click
   **Add receipt** for more lines.
4. On each line, click **Attach receipt** and pick the photo or PDF of that receipt. The file name shows on the line;
   click the cross to pick another one.
5. Add **Notes** if your approver needs context.
6. Click **Submit for approval**, or **Save draft** to finish it later. The receipts are uploaded right after the claim
   is saved.

## Attach or change receipts later
1. Open the claim from [Expense claims](/expenses/claims).
2. In the **Receipts** table, click **Attach** on a line and pick the photo or PDF of that receipt.
3. Click the file name to preview it, or the download icon to save it. Use the upload icon to replace a receipt and
   the bin icon to remove it.
4. When every line has its receipt, click **Submit**.

## After you submit
- The claim shows **Submitted** until someone decides on it.
- If it is **Rejected**, the reason is shown at the top. Fix it and click **Submit** again.
- When it is **Approved** and then **Paid**, the money is on its way. The **Reimbursed** date shows when.

## Good to know
- You cannot approve your own claim.
- You can attach, replace or remove receipts while the claim is a draft or rejected. After you submit, the receipts
  are locked.
- If a receipt cannot be uploaded when you click **Submit for approval**, the claim is saved as a draft instead. Attach
  the missing receipt on the claim page, then click **Submit**.
- Receipt files are stored in [Files](/files) with the claim. Removing a receipt from a line does not delete the file.
- When the claim is paid, its receipts are attached to the expense record it creates.
