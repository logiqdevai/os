---
title: Manage products, prices and coupons
summary: Keep a catalog of services, packages and plans with their prices and default tax, plus discount coupons.
order: 110
keywords: [product, archive product, restore product, archived products, service, price list, catalog, plan, coupon, discount code, recurring price, hourly price]
permissions: [finance.catalog.manage, finance.catalog.read]
mcp_tools: [finance_catalog_manage, finance_catalog_read, finance_products_get, finance_products_update, finance_products_archive, finance_products_unarchive, finance_products_add_price, finance_prices_update, finance_coupons_list, finance_coupons_create, finance_coupons_activate, finance_coupons_deactivate]
related: [create-an-invoice, set-up-a-recurring-subscription, set-up-tax-rates]
---

The catalog is shared by deals, proposals, invoices and subscriptions. Picking a product on an invoice line fills in the
description, price and tax for you.

## Before you start
- You need permission to manage the catalog.

## Add a product
1. Go to [Products & prices](/billing/catalog) and click **New product**.
2. Fill in **Name**, **Type** (for example **Service**, **Package**, **Maintenance plan**) and **Unit** (for example hour,
   month, project).
3. Pick a **Default tax** and add a **Description**.
4. Optional: add a first price with **Amount**, **Currency** and **Billing**. Choose **One-time** for a one-off price or
   an interval (for example **Monthly**) for a recurring price that subscriptions can use.
5. Click **Create product**.

## Change or archive a product
Click the actions button on the product's row:
- **Edit**: change the details, or add another price. Prices already used on invoices are kept; a changed amount becomes
  a new price.
- **Archive**: the product disappears from pickers. Existing invoices keep their lines.

To bring an archived product back, choose **Archived** in the filter next to the type filter, open the row's actions
button and choose **Restore**.

## Add a coupon
1. Click **New coupon**.
2. Fill in **Name**, an optional **Code**, the **Type** (**Percentage** or **Fixed amount**), the **Value**,
   **Currency (fixed)** for fixed amounts and **Max uses**.
3. Click **Create coupon**.

Coupons appear in the **Discount** field of the invoice editor. Use **Deactivate** or **Activate** on the **Coupons** tab.
