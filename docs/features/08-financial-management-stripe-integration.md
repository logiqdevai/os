# Financial Management & Payment Providers

> Linear: [LOG-104](https://linear.app/logiqdev/issue/LOG-104/financial-management-and-stripe-integration) · Status: Backlog

> **Canonical for:** customer-facing billing: billing profiles, the **products and services catalog** (used by 02 deal line items and 03 proposals), invoices, payments, refunds, subscriptions, recurring billing and dunning, taxes and discounts on invoices, project billing models, payment provider integrations (Stripe, Viva Wallet and others, several per organization), billing dashboards and the customer self-service billing capabilities surfaced by 07.
>
> **Boundary with 09 Income & Expense:** 08 owns what the agency **bills and collects** (accounts receivable, payment providers). 09 owns the **ledger**: every income and expense record, VAT position, payroll cost, P&L and profitability. Every invoice and payment in 08 automatically produces an income record in 09; 08 never records expenses and 09 never issues invoices.
>
> **Depends on:** [01](./01-users-organizations-permissions.md) (LOG-406) for permissions, approval rights (01 §95), separation of duties (01 §96), branding, branch-level finance (01 §34) · [02 CRM](./02-crm-sales-management.md) (LOG-404) for Companies and billing contacts · [03 Proposals](./03-proposal-quotation-generator.md) (LOG-303) as the origin of invoices and subscriptions · [04 Contracts](./04-contracts.md) (LOG-349) for billing context · [05 Projects](./05-project-management.md) (LOG-405) for milestone billing · [18 Time Tracking](./18-time-tracking.md) (LOG-408) for time and materials invoicing · [17 Documents](./17-documents-file-management.md) (LOG-407) for invoice PDFs · [11 Communication Center](./11-communication-center.md) (LOG-106) for invoice and reminder emails · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for recurring billing, dunning and reminders.
>
> **Consumed by:** 02 CRM (§19 customer revenue), 03 Proposals (catalog, tax), 07 Customer Portal (billing surface), 09 Income & Expense (income records), 05 Projects (financial context).

Develop a comprehensive **Financial Management** module that collects payments through **one or more payment providers** (Stripe and Viva Wallet) and automates the agency's billing, payments, subscriptions, invoicing, revenue tracking, and customer financial operations. The goal is to eliminate manual financial administration by providing a fully automated billing workflow integrated with projects and customer accounts.

The finance module should support one-time payments, recurring subscriptions, quotations, invoices, payment collection, refunds, taxes, and financial reporting while keeping customers and administrators synchronized in real time.

---

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md))

### Owned tables (28)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Customer billing** | | | |
| `BillingProfile` | `billing_profiles` | [L8119](../../api/prisma/schema.prisma#L8119) | 08 "Customer Billing" — billing profile of a Customer (CRM Company, 02). The customer record at each connected provider is a PaymentProviderObject (object_ty… |
| `PaymentMethod` | `payment_methods` | [L8169](../../api/prisma/schema.prisma#L8169) | 08 "Customer Billing" — stored payment methods; card data never stored, only provider tokens. A saved method belongs to one provider connection and can only … |
| **Catalog** | | | |
| `Product` | `products` | [L8202](../../api/prisma/schema.prisma#L8202) | 08 "Products & Services" — the platform catalog used by 02 deal line items, 03 proposals and 18 rates. |
| `Price` | `prices` | [L8232](../../api/prisma/schema.prisma#L8232) | 08 — a price of a product: one-time or recurring, per currency. |
| `TaxRate` | `tax_rates` | [L8258](../../api/prisma/schema.prisma#L8258) | 08 "Taxes & Discounts" — tax rates incl. VAT and regional rules. |
| `Coupon` | `coupons` | [L8291](../../api/prisma/schema.prisma#L8291) | 08 "Taxes & Discounts" — percentage or fixed discounts, reusable as coupons. |
| **Invoicing** | | | |
| `InvoiceTemplate` | `invoice_templates` | [L8319](../../api/prisma/schema.prisma#L8319) | 08 "Invoicing" — invoice templates: layout, branding and default texts. Organization branding (01 §15) is the fallback. |
| `Invoice` | `invoices` | [L8346](../../api/prisma/schema.prisma#L8346) | 08 "Invoicing" — the invoice. Numbering via NumberSequence (INV-2026-0001). |
| `InvoiceLineItem` | `invoice_line_items` | [L8463](../../api/prisma/schema.prisma#L8463) | 08 "Invoicing" — line items; milestone and time entries link project billing (05 §20, 18 §7). |
| `InvoiceWriteOff` | `invoice_write_offs` | [L8501](../../api/prisma/schema.prisma#L8501) | 08 "Automation" — reminder / dunning actions sent for an invoice. Delivery is 11/14. 08 "Invoicing" — one write-off of part or all of an invoice's amount due… |
| `InvoiceReminder` | `invoice_reminders` | [L8515](../../api/prisma/schema.prisma#L8515) |  |
| **Payments** | | | |
| `Payment` | `payments` | [L8537](../../api/prisma/schema.prisma#L8537) | 08 "Payments" — a payment received (online or manually recorded). Allocations split it across invoices. |
| `PaymentAllocation` | `payment_allocations` | [L8594](../../api/prisma/schema.prisma#L8594) | Partial and multi-invoice payments (08 "Partial payments"). |
| `Refund` | `refunds` | [L8610](../../api/prisma/schema.prisma#L8610) | 08 "Payments" — refunds against a payment. |
| `CreditNote` | `credit_notes` | [L8630](../../api/prisma/schema.prisma#L8630) | 08 "Invoicing" — credit notes issued against an invoice. Numbered via NumberSequence. |
| **Subscriptions** | | | |
| `Subscription` | `subscriptions` | [L8668](../../api/prisma/schema.prisma#L8668) | 08 "Subscription Management" — multiple active subscriptions per customer. |
| `SubscriptionItem` | `subscription_items` | [L8732](../../api/prisma/schema.prisma#L8732) | 08 — plan lines of a subscription (upgrades/downgrades change items, history in audit_events). |
| `DunningPolicy` | `dunning_policies` | [L8754](../../api/prisma/schema.prisma#L8754) | 08 "Recurring Billing" — dunning policy; steps are scheduled by the Automation Engine (20). |
| `ProjectBillingSettings` | `project_billing_settings` | [L8773](../../api/prisma/schema.prisma#L8773) | 08 "Project Billing" — how a project is billed (05 §63 consumes the result). |
| `PaymentProviderConnection` | `payment_provider_connections` | [L8803](../../api/prisma/schema.prisma#L8803) | 08 "Payment Providers" — one connected payment provider account of an organization. An organization can connect several providers (Stripe, Viva Wallet) and s… |
| `PaymentProviderObject` | `payment_provider_objects` | [L8867](../../api/prisma/schema.prisma#L8867) | 08 "Payment Providers" — the copy of a platform billing record at one provider connection (customer, product, price, tax rate, coupon). One row per record an… |
| `ProviderWebhookEvent` | `provider_webhook_events` | [L8890](../../api/prisma/schema.prisma#L8890) | Idempotent processing of provider webhooks (payment providers, email/SMS providers; signature providers also use SignatureEvent). |
| **Payment links, disputes, payouts, approvals and report schedules (08)** | | | |
| `PaymentLink` | `payment_links` | [L8980](../../api/prisma/schema.prisma#L8980) | 08 "Payment Providers" — a shareable, reusable hosted checkout: for one invoice, a price from the catalog or a free / custom amount. The provider-side object… |
| `PaymentDispute` | `payment_disputes` | [L9022](../../api/prisma/schema.prisma#L9022) | 08 "Payment Providers" — a dispute / chargeback opened at a provider against a payment. Created by the dispute.opened webhook event, closed by dispute.closed… |
| `PaymentPayout` | `payment_payouts` | [L9053](../../api/prisma/schema.prisma#L9053) | 08 "Payment Providers" — a payout from a provider balance to the bank (event payout.paid). Reconciled against the bank-side ledger record (09 LedgerSettlemen… |
| `FinanceApprovalRule` | `finance_approval_rules` | [L9087](../../api/prisma/schema.prisma#L9087) | 08 "Invoicing" / 09 "Audit Trail" — one approval policy for every money movement: invoices, refunds, credit notes, write-offs (08) and ledger records, employ… |
| `FinanceApproval` | `finance_approvals` | [L9120](../../api/prisma/schema.prisma#L9120) | 08 "Invoicing" / 09 "Audit Trail" — an approval request and decision for one step on one item. `entity_id` is the invoice, refund, credit note, ledger record… |
| `FinanceReportSchedule` | `finance_report_schedules` | [L9154](../../api/prisma/schema.prisma#L9154) | 08 "Financial Reporting" / 09 "Financial Dashboard" — a saved report definition with optional recurring e-mailed export (monthly / quarterly report to the ac… |

**Owned enums (26):** `ProductType`, `PriceType`, `BillingInterval`, `TaxBehavior`, `DiscountType`, `CouponDuration`, `InvoiceStatus`, `BillingModel`, `PaymentProvider`, `PaymentProviderConnectionStatus`, `ProviderObjectType`, `PaymentMethodType`, `PaymentStatus`, `RefundStatus`, `CreditNoteStatus`, `SubscriptionStatus`, `CollectionMethod`, `DunningAction`, `PaymentLinkStatus`, `PaymentDisputeStatus`, `PaymentPayoutStatus`, `VatValidationStatus`, `FinanceApprovalEntityType`, `FinanceApprovalDecision`, `FinanceReportFormat`, `NumberResetPolicy`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `Invoice.branch`, `PaymentProviderConnection.branch` |
| [01](./01-users-organizations-permissions.md) | `IntegrationConnection` (`integration_connections`) | `PaymentProviderConnection.integration_connection` |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `BillingProfile.organization`, `Coupon.organization`, `CreditNote.organization`, `DunningPolicy.organization` +15 more |
| [02](./02-crm-sales-management.md) | `CrmCompany` (`crm_companies`) | `BillingProfile.company`, `Invoice.company`, `Subscription.company` |
| [03](./03-proposal-quotation-generator.md) | `ProposalPaymentScheduleItem` (`proposal_payment_schedule_items`) | `Invoice.proposal_payment_schedule_item` |
| [04](./04-contracts.md) | `Contract` (`contracts`) | `Invoice.contract`, `Subscription.contract` |
| [05](./05-project-management.md) | `Project` (`projects`) | `Invoice.project`, `ProjectBillingSettings.project`, `Subscription.project` |
| [05](./05-project-management.md) | `ProjectMilestone` (`project_milestones`) | `InvoiceLineItem.milestone` |
| [09](./09-income-expense-management.md) | `LedgerPaymentMethod` (`ledger_payment_methods`) | `PaymentProviderConnection.ledger_payment_method` |
| [09](./09-income-expense-management.md) | `LedgerRecord` (`ledger_records`) | `Invoice.ledger_record`, `Payment.origin_ledger_record` |
| [11](./11-communication-center.md) | `CommMessage` (`comm_messages`) | `Invoice.sent_communication`, `InvoiceReminder.communication` |
| [17](./17-documents-file-management.md) | `Document` (`documents`) | `CreditNote.pdf_document`, `Invoice.pdf_document`, `Payment.receipt_document` |

**Reused enums:** `LedgerRecordType` ([09](./09-income-expense-management.md)), `LedgerReportBasis` ([09](./09-income-expense-management.md))

### Referenced by other modules

- [02](./02-crm-sales-management.md): `CrmDealLineItem`
- [03](./03-proposal-quotation-generator.md): `Proposal`, `ProposalLineItem`
- [05](./05-project-management.md): `Project`
- [09](./09-income-expense-management.md): `LedgerCategory`, `LedgerRecord`, `LedgerSettings`, `LedgerSettlement`, `LedgerSupplierProfile`, `RecurringExpense`
- [11](./11-communication-center.md): `CommDeliveryEvent`
- [18](./18-time-tracking.md): `BillingRate`, `TimeEntry`, `TimeEntryAdjustment`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `Contract.billing_model` ([04](./04-contracts.md), [L5455](../../api/prisma/schema.prisma#L5455)) — 04 §54, 18 §6 — billing model agreed in the contract (08 BillingModel); seeds ProjectBillingSettings on project creation.
- `RecurringExpense.interval` ([09](./09-income-expense-management.md), [L9829](../../api/prisma/schema.prisma#L9829)) — MONTH / QUARTER / YEAR, or WEEK/DAY with interval_count for custom recurrence (08 BillingInterval).
- `CommDeliveryEvent.provider_webhook_event_id` ([11](./11-communication-center.md), [L13090](../../api/prisma/schema.prisma#L13090)) — 08 ProviderWebhookEvent that carried this event.
- `Segment.definition` ([11](./11-communication-center.md), [L13208](../../api/prisma/schema.prisma#L13208)) — Filter tree: { and: [ { field, op, value }, { or: [...] } ] } over CRM fields, custom fields, tags, subscription plan / billing status / outstanding invoices…

<!-- schema-refs:end -->

<!-- access-channels:start -->

## Access channels & permissions

> Generated by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand. Standard: [Product Specification §4a](../Product_Specification.md). Rules: `.cursor/rules/roles-and-permissions-in-every-feature.mdc`.

Every capability of this module is built for **all access channels at once**. Each channel goes through the central authorization service ([01 §136](./01-users-organizations-permissions.md)) and the same permission keys, so roles and permissions exist from the first commit and are never added later.

| Channel | Required for this module |
| -- | -- |
| UI | Routes, navigation, buttons and fields gated by permission key; no-access state for `403`/`404` |
| REST API | One endpoint per resource action with `@RequirePermission`, organization taken from the credential, lists filtered by branch/team/project scope |
| MCP | A tool `<module>_<resource>_<action>` per agent-useful action, a thin adapter over the same service and validation, listed only to callers holding the key; sensitive tools need human confirmation when an AI agent calls them |
| API key / service account | Explicit permission keys and scope, never a human's full access; usable on every endpoint and MCP tool of this module; audit actor `SERVICE_ACCOUNT` |
| Webhooks and automation | Events, triggers and actions registered with [20](./20-automation-engine.md); automation runs as a service account or membership with the same checks |

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 33 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `finance.adjustments` | manage*, approve* |
| `finance.approval_rules` | manage* |
| `finance.billing_profiles` | manage* |
| `finance.billing_trash` | manage* |
| `finance.catalog` | read, manage |
| `finance.credit_notes` | manage* |
| `finance.dashboard` | read* |
| `finance.disputes` | manage* |
| `finance.dunning` | manage |
| `finance.invoice_templates` | manage |
| `finance.invoices` | read, create, update, delete*, archive, export*, approve*, send, void* |
| `finance.payment_links` | manage* |
| `finance.payment_providers` | manage* |
| `finance.payments` | read*, record*, refund* |
| `finance.project_billing` | manage |
| `finance.refunds` | approve* |
| `finance.reports` | read*, export*, manage |
| `finance.subscriptions` | read, manage* |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## Customer Billing

<!-- schema-section:start -->
> **Schema:** `BillingProfile` ([billing_profiles](../../api/prisma/schema.prisma#L8119)) · `PaymentMethod` ([payment_methods](../../api/prisma/schema.prisma#L8169)) — other modules: enum `PortalProfileChangeTarget` ([L7916](../../api/prisma/schema.prisma#L7916)) ([07](./07-customer-portal.md))
<!-- schema-section:end -->

Manage financial information for every customer, including:

* Billing profiles
* Company information
* Billing contacts
* Tax information
* Multiple payment methods
* Billing addresses
* Default payment methods
* Customer payment history

---

## Products & Services

<!-- schema-section:start -->
> **Schema:** `Product` ([products](../../api/prisma/schema.prisma#L8202)) · enum `ProductType` ([L7962](../../api/prisma/schema.prisma#L7962))
<!-- schema-section:end -->

> **Platform catalog.** This is the single products and services catalog of the Agency OS. 02 CRM deal line items and 03 Proposal line items select from it; 18 Time Tracking billing rates reference it.

Support creation and management of:

* Services (synced as products to each connected payment provider that supports a catalog)
* Development packages
* Maintenance plans
* Support plans
* Custom pricing
* Recurring plans
* One-time services
* Discounts

---

## Proposals & Quotations

<!-- schema-section:start -->
> **Schema:** `Invoice` ([invoices](../../api/prisma/schema.prisma#L8346)): `proposal_payment_schedule_item_id`, `proposal_version_id` · `Subscription` ([subscriptions](../../api/prisma/schema.prisma#L8668)): `proposal_version_id`
<!-- schema-section:end -->

> Defined by → [03 AI-Powered Proposal & Quotation Generator](./03-proposal-quotation-generator.md) · Linear LOG-303.

Quotes, estimates and proposals are one record owned by 03: line items, pricing, discounts, taxes, expiration, revisions, versions, PDF, customer acceptance and signature. Finance does not implement a separate quote entity.

Finance's responsibilities toward proposals:

* Provide the products and services catalog, tax rates and currencies used by proposal line items
* On proposal acceptance, create the invoice, deposit, payment schedule and subscription defined by the accepted proposal version (03 "Conversion to Project")
* Keep the invoice and subscription permanently linked to the accepted proposal version

---

## Invoicing

<!-- schema-section:start -->
> **Schema:** `CreditNote` ([credit_notes](../../api/prisma/schema.prisma#L8630)) · `FinanceApproval` ([finance_approvals](../../api/prisma/schema.prisma#L9120)) · `FinanceApprovalRule` ([finance_approval_rules](../../api/prisma/schema.prisma#L9087)) · `Invoice` ([invoices](../../api/prisma/schema.prisma#L8346)): `approved_by_user_id`, `sent_communication_id`, `uncollectible_at` · `InvoiceLineItem` ([invoice_line_items](../../api/prisma/schema.prisma#L8463)) · `InvoiceTemplate` ([invoice_templates](../../api/prisma/schema.prisma#L8319)) · `InvoiceWriteOff` ([invoice_write_offs](../../api/prisma/schema.prisma#L8501)) · enum `FinanceApprovalEntityType` ([L8948](../../api/prisma/schema.prisma#L8948)) · enum `InvoiceStatus` ([L8006](../../api/prisma/schema.prisma#L8006)) — other modules: `TimeEntryAdjustment` ([time_entry_adjustments](../../api/prisma/schema.prisma#L20744)) ([18](./18-time-tracking.md))
<!-- schema-section:end -->

> **Approvals, delivery, write-offs and numbering.** Approval of invoices, refunds, credit notes and write-offs follows `FinanceApprovalRule` (amount band, currency, branch, ordered approver steps) and is recorded in `FinanceApproval`; `Invoice.approved_by_user_id` keeps the final stamp, the requester can never approve their own item (01 §96). Delivery is traced by `Invoice.sent_communication_id` (the 11 message) and `Invoice.viewed_at`. Marking an invoice uncollectible sets `uncollectible_at`, `uncollectible_reason` and `written_off_amount` (status stays OVERDUE for reporting). `NumberSequence.format` and `reset_policy` hold the number pattern (e.g. `{PREFIX}-{YYYY}-{####}`) and yearly reset; numbers are allocated gap-free in the finalize transaction.

Provide complete invoice management including:

* Automatic invoice generation
* Manual invoices
* Recurring invoices
* Draft invoices
* Scheduled invoices
* Invoice numbering
* Custom branding
* Company logo
* Invoice templates
* Line items
* Taxes
* Discounts
* Notes
* Payment instructions
* Payment methods (card, bank transfer, cash)
* Due dates
* Partial payments
* Invoice status tracking
* PDF generation
* Invoice download
* Invoice email delivery
* Credit notes
* Invoice revisions

Invoice statuses should include:

* Draft
* Open
* Pending
* Paid
* Partially Paid
* Overdue
* Refunded
* Cancelled
* Void

---

## Payments

<!-- schema-section:start -->
> **Schema:** `Payment` ([payments](../../api/prisma/schema.prisma#L8537)): `tax_amount` · `Refund` ([refunds](../../api/prisma/schema.prisma#L8610)) · enum `FinanceApprovalEntityType` ([L8948](../../api/prisma/schema.prisma#L8948))
<!-- schema-section:end -->

> **Payment links.** A `PaymentLink` is a reusable hosted checkout (amount or price or invoice, expiry, max uses, accepted methods, QR from `url`); payments made through it carry `Payment.payment_link_id`. Managed with `finance.payment_links.manage`.

Support payment processing for:

* One-time payments
* Online invoice payments
* Subscription payments
* Deposit payments
* Milestone payments
* Partial payments
* Automatic payment collection
* Manual payment recording
* Refunds
* Failed payment recovery

Track:

* Payment status
* Payment history
* Transaction IDs
* Payment provider and connection
* Payment method
* Processing fees
* Tax fees
* Vat fees
* Refund history
* Payment receipts

---

## Payment Providers

<!-- schema-section:start -->
> **Schema:** `BillingProfile` ([billing_profiles](../../api/prisma/schema.prisma#L8119)): `preferred_provider_connection_id` · `Invoice` ([invoices](../../api/prisma/schema.prisma#L8346)): `provider_connection_id` · `Payment` ([payments](../../api/prisma/schema.prisma#L8537)): `payment_link_id`, `provider_connection_id` · `PaymentDispute` ([payment_disputes](../../api/prisma/schema.prisma#L9022)) · `PaymentLink` ([payment_links](../../api/prisma/schema.prisma#L8980)): `provider_connection_id` · `PaymentMethod` ([payment_methods](../../api/prisma/schema.prisma#L8169)): `provider_connection_id` · `PaymentPayout` ([payment_payouts](../../api/prisma/schema.prisma#L9053)) · `PaymentProviderConnection` ([payment_provider_connections](../../api/prisma/schema.prisma#L8803)): `currencies` · `PaymentProviderObject` ([payment_provider_objects](../../api/prisma/schema.prisma#L8867)) · `ProviderWebhookEvent` ([provider_webhook_events](../../api/prisma/schema.prisma#L8890)): `provider_connection_id` · `Subscription` ([subscriptions](../../api/prisma/schema.prisma#L8668)): `provider_connection_id` · enum `PaymentDisputeStatus` ([L8923](../../api/prisma/schema.prisma#L8923)) · enum `PaymentLinkStatus` ([L8915](../../api/prisma/schema.prisma#L8915)) · enum `PaymentPayoutStatus` ([L8932](../../api/prisma/schema.prisma#L8932)) · enum `PaymentProvider` ([L8031](../../api/prisma/schema.prisma#L8031)) · enum `PaymentProviderConnectionStatus` ([L8039](../../api/prisma/schema.prisma#L8039)) · enum `ProviderObjectType` ([L8047](../../api/prisma/schema.prisma#L8047))
<!-- schema-section:end -->

> **Disputes and payouts.** The adapter events `dispute.opened` / `dispute.closed` and `payout.paid` are stored as `PaymentDispute` and `PaymentPayout` (besides the raw `ProviderWebhookEvent`). Disputes are answered with `finance.disputes.manage`; payouts are reconciled against the connection's 09 ledger payment method.

Finance is **provider-agnostic**. An organization can connect several payment providers at once (Stripe and Viva Wallet) and several accounts of the same provider, for example one per country or branch, or test and live. Invoices, payments, subscriptions and the catalog are platform records. A provider is only where the money is collected.

### Provider adapters

Each provider is one adapter in `api/src/integrations/payments/<provider>/` that implements a shared `PaymentProviderAdapter` interface. The 08 services only call the interface, never a provider SDK, so adding a provider means one new `PaymentProvider` enum value and one adapter, with no change to invoices, payments, subscriptions or the portal.

The interface covers:

* Connect and verify credentials (API keys or OAuth), read the account id and report capabilities
* Sync customers, products, prices, tax rates and coupons when the provider has them (stored as `PaymentProviderObject` rows, one per record and connection)
* Create a hosted checkout for an invoice or one-time payment (Stripe Checkout, Viva Wallet Smart Checkout)
* Save a payment method (card token, mandate) and charge a saved method off-session
* Full and partial refunds
* Provider-native subscriptions, when the provider supports them
* Verify and parse webhooks into normalized events: `payment.succeeded`, `payment.failed`, `payment.refunded`, `dispute.opened`, `dispute.closed`, `subscription.updated`, `payout.paid`
* Processing fees, payouts and health checks

Capabilities differ per provider and are stored on the connection (`capabilities`). The UI and the services only offer what the connection supports, for example no partial refund button when the provider has none.

Supported providers: **Stripe** and **Viva Wallet**.

### Connections

An organization connects a provider in two steps. The provider **credentials** (API keys, webhook signing secret) are entered once in Admin → Integrations (01 §156–§161, `organizations.integrations.manage`) and live in an Integration Connection of category Payments. Finance settings then creates the payment connection that points at it and configures routing. This needs `finance.payment_providers.manage`. Each connection has:

* A display name shown to admins and, when several are offered, to customers at checkout
* Mode (test or live) and status (pending, active, error, disconnected)
* A link to the Integration Connection that holds the encrypted credentials and webhook signing secret (01 §157–§158). Secrets are never stored on the payment connection and never shown again after saving. The platform `.env` no longer holds `STRIPE_*` keys (01 §160)
* Accepted currencies and payment method types, a priority and a default flag
* An optional branch (01 §34), so a branch can collect through its own account
* The 09 ledger payment method that payouts and fees are booked against

### Routing

When an invoice is finalized, or when a customer starts an online payment, Finance picks the connection in this order:

1. The connection already set on the invoice or subscription
2. The billing profile's preferred connection
3. Active connections of the invoice's branch, then of the whole organization, that accept the invoice currency and the chosen method type, by lowest priority
4. The organization's default connection

If several connections still match and the invoice allows it, the portal (07) lets the customer choose between them, for example card through Stripe or Viva Wallet. The chosen connection is saved on the invoice and on the payment. No match blocks online payment and shows the payment instructions for bank transfer instead.

### Subscriptions on providers without native subscriptions

When the connection supports provider subscriptions (Stripe), the subscription is mirrored at the provider (`provider_subscription_id`). Otherwise (for example Viva Wallet), the platform runs the schedule. 20 Automation generates each renewal invoice and charges the customer's saved payment method on that connection, and failed charges follow the same dunning policy. Customers see no difference.

### Webhooks

Each connection has its own webhook endpoint (`/webhooks/payments/:connectionId`). Events are verified with that connection's signing secret, stored once in `ProviderWebhookEvent` (unique per provider event id) and processed idempotently. Unverified events are rejected and audited.

### Changing or disconnecting a provider

* Saved payment methods belong to the connection that issued them and cannot move to another provider. Customers re-enter their payment details when the organization switches.
* A connection with active subscriptions, open online payments or saved methods in use cannot be disconnected until they are moved or cancelled. The settings screen lists what blocks it.
* Disconnected connections keep their history. Past payments, refunds and invoices stay linked for reporting and audit.

### Reporting

Dashboards and reports can be filtered and grouped by provider and connection: volume, success rate, fees, refunds, disputes and payouts.

---

## Subscription Management

<!-- schema-section:start -->
> **Schema:** `Subscription` ([subscriptions](../../api/prisma/schema.prisma#L8668)): `setup_fee` · enum `BillingInterval` ([L7980](../../api/prisma/schema.prisma#L7980)) · enum `SubscriptionStatus` ([L8090](../../api/prisma/schema.prisma#L8090))
<!-- schema-section:end -->

Provide a complete subscription management system supporting:

* Monthly subscriptions
* Annual subscriptions
* Custom billing intervals
* Setup fees
* Subscription upgrades
* Subscription downgrades
* Plan changes
* Pause subscriptions
* Resume subscriptions
* Cancel subscriptions
* Scheduled cancellations
* Renewal management
* Automatic renewals
* Subscription history

Support multiple active subscriptions per customer.

---

## Recurring Billing

<!-- schema-section:start -->
> **Schema:** `BillingProfile` ([billing_profiles](../../api/prisma/schema.prisma#L8119)): `dunning_policy_id` · `DunningPolicy` ([dunning_policies](../../api/prisma/schema.prisma#L8754)) · enum `DunningAction` ([L8106](../../api/prisma/schema.prisma#L8106))
<!-- schema-section:end -->

Automate recurring billing through:

* Automatic invoice generation
* Automatic payment collection
* Renewal reminders
* Failed payment retries
* Dunning management
* Expiration notifications
* Upcoming renewal notifications
* Automatic subscription renewals

---

## Taxes & Discounts

<!-- schema-section:start -->
> **Schema:** `BillingProfile` ([billing_profiles](../../api/prisma/schema.prisma#L8119)): `custom_pricing` · `Coupon` ([coupons](../../api/prisma/schema.prisma#L8291)) · `TaxRate` ([tax_rates](../../api/prisma/schema.prisma#L8258)): `is_reverse_charge` · enum `TaxBehavior` ([L7989](../../api/prisma/schema.prisma#L7989)) · enum `VatValidationStatus` ([L8941](../../api/prisma/schema.prisma#L8941))
<!-- schema-section:end -->

> **VAT validation and reverse charge.** `BillingProfile.vat_validation_status`, `vat_validated_at` and `reverse_charge` hold the VIES result; a `TaxRate` with `is_reverse_charge` (0%) is applied for EU B2B customers with a valid VAT id. `TaxRate.tax_category` groups rates for reports and `TaxRate.invoice_note` is the legal text printed on the invoice.

Support flexible pricing with:

* Tax rates
* VAT support
* Tax exemptions
* Inclusive and exclusive taxes
* Regional tax rules
* Percentage discounts
* Fixed discounts
* Customer-specific pricing

---

## Elorus Invoicing & myDATA

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

> **Pricing (proposal, 2026-12-31):** Elorus invoicing with myDATA is a paid add-on. This module bills the agency's own clients; the organization's own subscription to Logiqdev OS is 01 §105: [Pricing plans and billing features](https://claude.ai/artifact/6iVCtoaZDAPkRNYat2SFUt).

> **Status:** planned, spec only (decided 2026-12-29). The proposed tables and columns below are not in `schema.prisma` yet.

### Why

Our organization issues its legal invoices in **Elorus**, a Greek invoicing service. Elorus transmits each invoice to **AADE myDATA**, receives the **MARK** number and produces the legal PDF with the QR code. Today the OS has its own invoices (this module), and someone would have to retype them in Elorus.

With this integration, an invoice made in the OS is **issued through Elorus automatically**. The OS stays the place where we work: customers, projects, time, approvals, payments and reports. Elorus is the **legal issuer** for organizations that connect it.

### Connection (Admin → Integrations)

* **Provider and category.** New provider `ELORUS` in the new category `INVOICING` (01 §156). Elorus is added on user request (2026-12-29).
* **Fields.** Following the registry rules in `api/src/shared/constants/integration-providers.ts`:
  * **Secret:** `api_key`. It is the API key from the Elorus user profile, sent as `Authorization: Token <api_key>`.
  * **Config:** `organization_id` (Elorus Settings → Organization → Organization ID, sent as `X-Elorus-Organization`). The API version is fixed by the adapter to `v1.2` (v1.1 is being retired by Elorus).
* **Demo and live (dev/staging support).** The connection's **mode** chooses the Elorus environment:
  * `TEST` = **Elorus demo**. The adapter adds the header `X-Elorus-Demo: 1` to every request. Elorus then uses a demo organization:
    * nothing reaches myDATA, and nothing is legally issued,
    * Elorus does not send emails,
    * Elorus resets demo data on the 1st of every month.
  * `LIVE` = real invoices, sent to myDATA.
  * An organization can have one TEST and one LIVE connection, and choose which one is the default.
* **Environments.**
  * **Local development:** the seed creates a Platform-source TEST connection from `ELORUS_API_KEY` and `ELORUS_ORGANIZATION_ID` in `.env.staging`, like the other providers (01 §160).
  * **Live deployment:** **os.logiqdev.com runs on the staging environment and database**, so the mode is never forced by the deployment environment. It is always the connection's own mode. A TEST connection shows a yellow **"Demo: not sent to myDATA"** badge on every invoice it issues.
* **Verify.** The connection is verified with a cheap read, for example listing document types. It also checks that the organization id is valid (Elorus answers 403 when the organization header is wrong).
* **Who.** `organizations.integrations.manage*` with recent MFA, like every integration. AI agents cannot connect or rotate the key.

### Mapping setup (Finance → Settings → Elorus)

The first time, a setup page reads the Elorus organization and pre-fills the mappings. A person reviews them before the integration is switched on.

| OS | Elorus | Notes |
| -- | -- | -- |
| Invoice kind (product sale, services) | `documenttype` + its sequence | Default: services invoice (myDATA type 2.1) and sales invoice (1.1). Retail receipts (11.x) for B2C later |
| Credit note | credit note `documenttype` | myDATA 5.1 (correlated) |
| `TaxRate` (08) | Elorus tax (`aade_type`, for example 1 = 24%) | One Elorus tax per OS rate. Exemptions carry the exemption reason |
| Product or category (08 catalog, 09 category) | `mydata_classification_category` + `mydata_classification_type` | Organization default, overridable per product, for example `category1_3` / `E3_561_001` for services |
| Payment method (09 `LedgerPaymentMethod`) | `payment_method` code | 1 domestic bank account, 3 cash, 6 web banking, 7 POS/e-POS … |
| Customer (02 company + 08 `BillingProfile`) | Elorus contact | Matched by VAT number (ΑΦΜ), then by email. Created when missing. Our id is kept on the contact |
| Currency | `currency_code`, `exchange_rate` | EUR default. Other currencies send the rate of the invoice date |

Mappings are stored in `ElorusSettings` (proposed). Missing mappings block issuing with a clear message such as "Map VAT 13% to an Elorus tax".

### Invoice flow

1. **Draft in the OS.** Drafts stay in the OS only and are not sent to Elorus. The usual approvals apply (`FinanceApprovalRule`).
2. **Issue.** When an invoice is issued in the OS (button, automation or recurring billing) and the organization has an active default Elorus connection:
   1. The customer is synced to an Elorus contact.
   2. The invoice is created in Elorus with `draft: false`, together with its lines, mapped taxes, classifications and payment method.
   3. Elorus assigns the **legal number** from its sequence and transmits to myDATA. The OS stores the Elorus id, the legal number, the **MARK** and the myDATA status.
3. **Numbering.**
   * With Elorus connected, the **Elorus number is the legal invoice number** shown everywhere: PDF, portal and emails.
   * The OS number (`INV-2026-0001`) stays as an internal reference.
   * Without Elorus, OS numbering works as today.
4. **PDF.** The **Elorus PDF** (with MARK and QR) is downloaded and stored as a 17 Document. It becomes the invoice PDF in the portal and in emails. The OS template PDF is used only for drafts and previews.
5. **Email.** The OS sends the invoice email itself through 11, using the organization's email connection with the Elorus PDF attached. It does not use Elorus email, so demo mode behaves the same and the email history stays in the OS.
6. **Payments.**
   * A payment recorded in the OS (manual, Stripe, Viva Wallet) creates an Elorus **cash receipt** against the invoice, with the mapped payment method.
   * An invoice paid at once (for example card checkout) sends `paid_on_receipt` instead.
   * Refunds create the matching Elorus record.
7. **Credit notes and voids.**
   * An OS credit note is created in Elorus as a credit note linked to the original invoice, and gets its own MARK.
   * Voiding an issued invoice voids it in Elorus. Issued invoices are never deleted, in either system.
8. **Edits after issue.** These are not allowed, because Elorus locks issued invoices. The fix is a credit note and a new invoice, the same rule as today.

**Status on the invoice** (proposed columns on `Invoice` and `CreditNote`):

* `elorus_connection_id`, `elorus_id`, `legal_number`
* `mydata_mark`, `mydata_uid`, `mydata_status` (enum `MydataStatus`: NOT_APPLICABLE, PENDING, TRANSMITTED, FAILED, DEMO)
* `mydata_error`, `legal_pdf_document_id`
* `external_sync_status` (enum: NOT_SYNCED, QUEUED, SYNCED, FAILED), `external_synced_at`

The invoice page shows a small panel: "Elorus #A-123 · MARK 4000… · Transmitted", or the error with **Retry**.

### Reliability

* **Queue.** All Elorus calls go through a per-organization job queue, never inside the user's request. The user sees "Issuing…", and then the result arrives through realtime.
* **Rate limits.** The published limits are 60 requests per minute and 1,000 per day **per Elorus user**. The queue throttles to 50 per minute and warns administrators at 80% of the daily limit. On HTTP 429 it waits for `Retry-After`.
* **No duplicates.**
  * Creates are never retried blindly. Before retrying a create, the adapter looks for an existing Elorus record with our reference (the OS invoice id, stored in the Elorus record's reference field), and links it if found.
  * Reads may be retried, up to 3 times with backoff.
* **myDATA status.** No Elorus webhooks were found, so the status is polled. It is read right after issuing, then with backoff (1 min, 5 min, 30 min, 2 h) until it is TRANSMITTED or FAILED. FAILED raises a notification (14) to finance managers.
* **Demo resets.** When a demo record returns 404 (after Elorus's monthly reset), the link is marked stale and the next action re-creates it. LIVE connections never do this.
* **Usage and errors** are reported through the integration layer (`IntegrationUsageDaily`, connection `last_error`, ERROR status on 401 or 403).

### Not in the first version (later)

* **Import from Elorus:** existing contacts, products and past invoices, for history and reports.
* **Supplier invoices received through myDATA**, imported into 09 as expense records (`LedgerInvoiceImport`, source `ELORUS`). This would replace manual upload for invoices that already exist electronically.
* **B2C retail receipts** (myDATA 11.x) for card or POS sales.
* **Two-way sync** of invoices created directly in Elorus. The first version is OS → Elorus only. An invoice someone creates in Elorus by hand does not appear in the OS.

### Permissions, API, MCP, audit, events

* **Permissions.**
  * The connection: `organizations.integrations.read` and `organizations.integrations.manage*` (existing).
  * Mappings: new `finance.elorus.manage*`.
  * Issuing still needs `finance.invoices.send`. The integration adds no bypass.
  * Retrying a failed sync: new `finance.elorus.retry`.
  * Reading the status panel: `finance.invoices.read`.
* **REST.**
  * `GET|PUT /finance/elorus/settings` (mappings), `POST /finance/elorus/settings/prefill`, `GET /finance/elorus/status` (queue and daily usage).
  * `POST /finance/invoices/:id/elorus/retry`, `GET /finance/invoices/:id/elorus`.
* **MCP.** `finance_elorus_status_get` and `finance_invoice_mydata_get` (read). `finance_invoice_elorus_retry` is set to Ask. Mappings and the connection are human-only.
* **Events (20).** `finance.invoice.legally_issued` (with MARK), `finance.invoice.mydata_failed`, `finance.elorus.daily_limit_warning`.
* **Audit.**
  * Integration events (`integration.*`) are recorded as today.
  * Plus: `finance.elorus.settings_updated` (with diff), `finance.invoice.legally_issued`, `finance.invoice.mydata_failed`, `finance.invoice.elorus_retried`.

## Financial Dashboard

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Billing and revenue dashboard. Profit and loss, expenses, VAT position and project profitability are in [09 Income & Expense](./09-income-expense-management.md).

Provide real-time billing dashboards displaying:

* Total revenue
* Monthly revenue
* Annual revenue
* Monthly Recurring Revenue (MRR)
* Annual Recurring Revenue (ARR)
* Outstanding invoices
* Paid invoices
* Overdue invoices
* Active subscriptions
* Churn rate
* Customer Lifetime Value (LTV)
* Average Revenue Per Customer (ARPU)
* Revenue by customer
* Revenue by project
* Revenue by service
* Payment success rate
* Refund totals

---

## Financial Reporting

<!-- schema-section:start -->
> **Schema:** `FinanceReportSchedule` ([finance_report_schedules](../../api/prisma/schema.prisma#L9154)) · enum `FinanceReportFormat` ([L8965](../../api/prisma/schema.prisma#L8965))
<!-- schema-section:end -->

> **Saved and scheduled reports.** A `FinanceReportSchedule` stores a report definition (`report_key`, filters, format) and an optional recurring e-mailed delivery (frequency, recipients), run by 20 and delivered by 11. Exports need `finance.reports.export`; saving and scheduling need `finance.reports.manage`. The same table serves the 09 reports.

Generate reports including:

* Revenue reports
* Invoice reports
* Subscription reports
* Tax reports
* Outstanding balances
* Customer payment history
* Cash flow reports
* Financial summaries
* Monthly reports
* Quarterly reports
* Annual reports

Support exporting reports to:

* PDF
* Excel
* CSV

---

## Project Billing

<!-- schema-section:start -->
> **Schema:** `InvoiceLineItem` ([invoice_line_items](../../api/prisma/schema.prisma#L8463)): `adjustment_amount` · `ProjectBillingSettings` ([project_billing_settings](../../api/prisma/schema.prisma#L8773)) · enum `BillingModel` ([L8020](../../api/prisma/schema.prisma#L8020))
<!-- schema-section:end -->

Connect financial operations directly with projects.

Support:

* Fixed-price projects
* Milestone billing
* Time & Materials billing
* Retainer contracts
* Maintenance contracts
* Recurring project billing
* Automatic invoice creation based on project milestones (05 §20)
* Time and materials invoicing from approved billable time entries ([18 Time Tracking](./18-time-tracking.md) §7)
* Billable and non-billable classification comes from 18; write-offs and write-ups at invoicing time are recorded here

---

## Customer Self-Service

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Finance defines the customer billing capabilities; [07 Customer Portal](./07-customer-portal.md) §10 surfaces them. Customer identity and the Finance customer role come from 01 §79.

Customers should be able to:

* View invoices
* Download invoices
* Pay invoices online
* View payment history
* Manage payment methods
* Choose the payment provider when the organization offers more than one
* View active subscriptions
* Upgrade subscriptions
* Cancel subscriptions
* Download receipts
* View quotes
* Accept quotes
* View billing history

---

## Automation

<!-- schema-section:start -->
> **Schema:** `InvoiceReminder` ([invoice_reminders](../../api/prisma/schema.prisma#L8515)): `automation_run_id` · `InvoiceWriteOff` ([invoice_write_offs](../../api/prisma/schema.prisma#L8501))
<!-- schema-section:end -->

> Engine defined by → [20 Automation Engine](./20-automation-engine.md) · Linear LOG-410. Notifications delivered by → [14](./14-notifications-activity-center.md) · Linear LOG-403. Emails sent through → [11 Communication Center](./11-communication-center.md) · Linear LOG-106.

Finance registers these scheduled jobs and rules with the engine:

* Invoice generation
* Invoice delivery
* Payment confirmations
* Payment reminders
* Subscription renewals
* Failed payment notifications
* Overdue invoice reminders
* Quote follow-ups
* Receipt generation
* Credit note generation
* Financial notifications

---

## AI Financial Assistant

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Integrate AI throughout the finance module to automate administrative work and provide business insights.

AI should be capable of:

* Creating invoices from projects, milestones and approved time
* Generating billing reports and summarizing revenue, MRR and collections
* Drafting payment reminder emails
* Predicting payment risk and churn

Proposal generation is 03; ledger analysis, expense categorization and P&L summaries are 09.

The Financial Management module should provide a seamless, automated billing experience by integrating any connected payment provider with projects, customers, subscriptions, invoicing, and reporting, significantly reducing manual financial administration while providing complete visibility into the agency's financial operations.
