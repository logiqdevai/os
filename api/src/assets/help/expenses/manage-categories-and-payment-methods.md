---
title: Manage categories and payment methods
summary: Set up income and expense categories, bank accounts and cash boxes, ledger defaults like VAT and fiscal year, and the trash period.
order: 80
keywords: [category, archive category, restore category, archived payment method, chart of accounts, expense category, bank account, cash, payment method, fiscal year, default vat, p&l line, trash period, keep deleted records, overdue alerts, monthly summary, expense reminders, ai categorize, subscription sync]
permissions: [finance.categories.manage, finance.ledger_settings.manage, finance.expenses_trash.manage]
mcp_tools: [finance_categories_manage, finance_categories_read, expenses_trash_retention_update, finance_categories_update, finance_categories_archive, finance_categories_restore, finance_ledger_payment_methods_list, finance_ledger_payment_methods_create, finance_ledger_payment_methods_update, finance_ledger_payment_methods_archive, finance_ledger_payment_methods_restore, finance_ledger_settings_get, finance_ledger_settings_update]
related: [record-an-expense, view-profit-and-loss, approve-expense-records, restore-from-the-trash]
---

Go to [Categories & settings](/expenses/categories). It has five tabs: **Expense categories**, **Income categories**,
**Payment methods**, **Settings** and **Trash**.

## Add a category
1. Open **Expense categories** or **Income categories** and click **New category**.
2. Fill in **Name**, an optional **Parent** (to make a subcategory), the **P&L line**, a **Default VAT** and, for
   expenses, **Counts as operating expense**.
3. Click **Create**.

Subcategories inherit the P&L line of their parent. Use **Edit** or **Archive** on a category to change it. To bring an
archived category back, turn on **Show archived** and click **Restore** on it.

## Add a bank account or cash box
1. Open **Payment methods** and click **New payment method**.
2. Fill in **Name** (for example "Piraeus business account"), **Type** and **Currency**.
3. Turn on **Track balance** and enter the **Opening** balance **As of** a date to follow the running balance.
4. Click **Create**.

Tracked accounts appear in **Cash position** on [Income & expenses](/expenses).

Click **Archive** on a payment method to stop offering it. To bring it back, turn on **Show archived** and click
**Restore**.

## Settings
On the **Settings** tab, set **Default VAT on expenses**, **Default VAT on income**, **Fiscal year starts** and the
**Approval threshold**. You need permission to manage ledger settings.

## Automatic reminders, summaries and categories
These run on their own and are all on by default. Turn them on or off on the **Settings** tab.
- **Sync invoices from Billing** and **Sync subscription invoices**: finalized invoices become income records
  automatically; subscription invoices have their own switch and show the source **Subscription**.
- **Remind before expenses are due**: members who can see expenses get a notification about unpaid expenses and
  recurring expenses due within this many days (7 by default; `0` turns it off). Each member only hears about records
  they can see.
- **Overdue alerts**: members who can see income or expenses are told when records in their access become overdue.
- **Monthly summary**: on the 1st of each month, members who can see the whole profit and loss get last month's
  income, expenses, profit, VAT and open balances.
- **Categorize new expenses with AI** (shown when **AI features** is on): new expense records without a category are
  categorized with your organization's AI connection (Admin → Integrations) every 10 minutes. The category is set when the AI
  is at least 60% sure; otherwise the suggestion is only stored on the record. Records in a closed period are left alone.

## Trash
On the **Trash** tab, **Keep trashed items for** sets how long deleted draft records stay in the
[Income & expenses trash](/expenses/trash) before they are deleted permanently. **Organization default** follows the
period set for the whole organization. You need permission to manage the Income & expenses trash to change it; others
see the current period. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

You need permission to manage categories for the category and payment method tabs.
