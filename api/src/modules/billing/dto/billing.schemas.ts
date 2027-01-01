import { z } from 'zod';
import {
    BillingInterval, BillingModel, CollectionMethod, CouponDuration, DiscountType, DunningAction, FinanceApprovalEntityType, InvoiceStatus, LedgerRecordType,
    PaymentLinkStatus, PaymentMethodType, PaymentProvider, PaymentStatus, PriceType, ProductType, RefundStatus, SubscriptionStatus, TaxBehavior,
} from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { currency, dateStr, money, moneyPos, percent } from '@/modules/ledger/dto/ledger.schemas';
import { optionalText } from '@/shared/utils/zod/zod-fields.utils';

/** 08 Billing schemas — one per action, used by REST (ZodBodyPipe) and MCP tools alike. */
const uuid = z.string().uuid();
const optUuid = uuid.nullable().optional();
const address = z.object({
    line1: z.string().max(200).optional().describe('Street and number.'),
    line2: z.string().max(200).optional().describe('Additional address line (floor, suite…).'),
    city: z.string().max(120).optional().describe('City.'),
    postal_code: z.string().max(20).optional().describe('Postal code.'),
    region: z.string().max(120).optional().describe('Region, state or province.'),
    country: z.string().max(2).optional().describe('Country as an ISO 3166-1 alpha-2 code, e.g. `GR`.'),
}).nullable().optional();

// --- Catalog -------------------------------------------------------------------------------------------
export const PriceSchema = z.object({
    name: optionalText(120).describe('Optional label of the price, e.g. "Annual plan".'),
    currency: currency.meta({ description: 'ISO 4217 currency code of the price (upper-cased).', example: 'EUR' }),
    unit_amount: moneyPos.meta({ description: 'Price per unit as a decimal (number or string, up to 4 decimals), in `currency`. Tax is applied on top or extracted depending on the tax rate behavior.', example: '120.00' }),
    type: z.nativeEnum(PriceType).optional().describe('`ONE_TIME` or `RECURRING`. A price with an `interval` is always recurring. Default: `ONE_TIME`.'),
    interval: z.nativeEnum(BillingInterval).nullable().optional().describe('Billing interval of a recurring price. Default for recurring prices: `MONTH`.'),
    interval_count: z.number().int().min(1).max(36).nullable().optional().describe('Number of intervals per billing period, e.g. `3` with `MONTH` bills every three months. Default for recurring prices: 1.'),
    trial_days: z.number().int().min(0).max(365).nullable().optional().describe('Free trial length in days that subscriptions using this price get by default.'),
    setup_fee: moneyPos.nullable().optional().meta({ description: 'One-time setup fee billed on the first subscription invoice, as a decimal in `currency`.', example: '50.00' }),
    is_active: z.boolean().optional().describe('Whether the price can be chosen for new invoices and subscriptions. Default: `true`.'),
});
export type PriceDto = z.infer<typeof PriceSchema>;
export const CreateProductSchema = z.object({
    name: z.string().trim().min(1).max(160).describe('Product or service name.'),
    type: z.nativeEnum(ProductType).optional().describe('Kind of product, used for grouping and reporting.'),
    description: optionalText(2000).describe('Description shown when the product is picked.'),
    unit: optionalText(40).describe('Unit of measure shown on invoice lines, e.g. `h`, `month`, `license`.'),
    default_tax_rate_id: optUuid.describe('Tax rate applied to invoice lines of this product when the line sets no rate or percentage.'),
    is_active: z.boolean().optional().describe('Whether the product can be picked. Default: `true`.'),
    prices: z.array(PriceSchema).max(20).optional().describe('Prices to create with the product (up to 20). Only on create; manage prices later with the price endpoints.'),
});
export const UpdateProductSchema = CreateProductSchema.partial().omit({ prices: true });
export type CreateProductDto = z.infer<typeof CreateProductSchema>;
export type UpdateProductDto = z.infer<typeof UpdateProductSchema>;
export const ProductQuerySchema = BaseListQuerySchema.extend({
    type: z.nativeEnum(ProductType).optional().describe('Only products of this type.'),
    active: boolish.describe('`true` for active products only, `false` for inactive only. Default: both.'),
    archived: boolish.describe('`true` returns only archived products. Default: only products that are not archived.'),
});
export type ProductQuery = z.infer<typeof ProductQuerySchema>;

export const CreateTaxRateSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Name shown on invoices and in pickers, e.g. "VAT 24%".'),
    percentage: percent.meta({ description: 'Tax percentage between 0 and 100. Stored as 0 when `is_reverse_charge` is true.', example: '24' }),
    country: z.string().max(2).nullable().optional().describe('ISO 3166-1 alpha-2 country the rate belongs to.'),
    region: optionalText(120).describe('Region or state the rate belongs to.'),
    behavior: z.nativeEnum(TaxBehavior).optional().describe('`EXCLUSIVE`: the tax is added on top of line amounts. `INCLUSIVE`: line amounts already include the tax, which is extracted.'),
    is_default: z.boolean().optional().describe('Make this the organization default rate. Clears the flag on every other rate.'),
    is_active: z.boolean().optional().describe('Whether the rate can be chosen. Default: `true`.'),
    is_reverse_charge: z.boolean().optional().describe('Reverse-charge rate: the buyer accounts for the VAT, so the percentage is 0.'),
    tax_category: optionalText(40).describe('Free-form tax category code for your accountant or tax filing.'),
    invoice_note: optionalText(500).describe('Note printed on invoices that use this rate, e.g. an exemption article.'),
});
export const UpdateTaxRateSchema = CreateTaxRateSchema.partial();
export type CreateTaxRateDto = z.infer<typeof CreateTaxRateSchema>;
export type UpdateTaxRateDto = z.infer<typeof UpdateTaxRateSchema>;

export const CreateCouponSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Coupon name shown on invoices.'),
    code: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/, 'letters, digits, - and _ only').nullable().optional().meta({ description: 'Optional code (letters, digits, `-` and `_`), stored in upper case and unique in your organization.', example: 'WELCOME10' }),
    type: z.nativeEnum(DiscountType).describe('`PERCENTAGE` of the subtotal, or a `FIXED` amount in `currency`.'),
    value: moneyPos.meta({ description: 'Discount value: a percentage (at most 100) for `PERCENTAGE`, an amount for `FIXED`. A fixed discount never exceeds the invoice subtotal.', example: '10' }),
    currency: currency.nullable().optional().meta({ description: 'Currency of a `FIXED` discount (required for it). The coupon then only applies to invoices in this currency.', example: 'EUR' }),
    duration: z.nativeEnum(CouponDuration).optional().describe('How long the discount lasts on a subscription: `ONCE`, `REPEATING` (for `duration_months`) or `FOREVER`.'),
    duration_months: z.number().int().min(1).max(60).nullable().optional().describe('Number of months for a `REPEATING` coupon.'),
    max_redemptions: z.number().int().min(1).nullable().optional().describe('Maximum number of times the coupon can be redeemed. A redemption is counted when an invoice using it is finalized. Default: unlimited.'),
    valid_from: dateStr.nullable().optional().meta({ description: 'First day the coupon can be used (YYYY-MM-DD).', example: '2026-01-01' }),
    valid_until: dateStr.nullable().optional().meta({ description: 'Last day the coupon can be used (YYYY-MM-DD).', example: '2026-12-31' }),
    is_active: z.boolean().optional().describe('Whether the coupon can be used. Default: `true`.'),
}).refine((v) => v.type !== 'PERCENTAGE' || Number(v.value) <= 100, { message: 'A percentage discount is at most 100', path: ['value'] })
    .refine((v) => v.type !== 'FIXED' || !!v.currency, { message: 'A fixed discount needs a currency', path: ['currency'] });
export type CreateCouponDto = z.infer<typeof CreateCouponSchema>;

// --- Billing profiles ---------------------------------------------------------------------------------------
export const CreateBillingProfileSchema = z.object({
    company_id: uuid.describe('ID of the CRM company this profile bills. A company has at most one billing profile.'),
    legal_name: z.string().trim().min(1).max(200).describe('Legal name printed on invoices.'),
    billing_email: z.string().email().nullable().optional().describe('Address invoices and reminders are sent to when no recipient is given.'),
    billing_contact_ids: z.array(uuid).max(20).optional().describe('IDs of CRM contacts who receive billing communication (up to 20).'),
    billing_address: address.describe('Address printed in the bill-to block of invoices.'),
    shipping_address: address.describe('Shipping address, when it differs from the billing address.'),
    tax_id: optionalText(40).describe('Tax identification number of the customer.'),
    vat_number: optionalText(40).describe('VAT number of the customer. Default on create: the VAT number of the CRM company. Changing it resets its validation status.'),
    tax_exempt: z.boolean().optional().describe('Customer is exempt from tax: invoice lines get 0% tax.'),
    reverse_charge: z.boolean().optional().describe('Reverse charge applies: invoice lines get 0% tax and the PDF carries a reverse-charge note.'),
    currency: currency.optional().meta({ description: 'Default invoice currency. Default on create: company currency, else organization default, else `EUR`.', example: 'EUR' }),
    payment_terms_days: z.number().int().min(0).max(365).optional().describe('Days between issue date and due date on new invoices (when the invoice template sets none).'),
    dunning_policy_id: optUuid.describe('Dunning policy for unpaid invoices of this customer. `null` uses the organization default policy.'),
    preferred_provider_connection_id: optUuid.describe('Payment provider connection to use first for online payments of this customer.'),
    custom_pricing: z.record(z.string(), z.union([z.number(), z.string()])).nullable().optional().describe('Customer-specific prices as a free-form map (e.g. product or price ID to amount), for reference.'),
    notes: optionalText(5000).describe('Internal notes about billing this customer.'),
});
export const UpdateBillingProfileSchema = CreateBillingProfileSchema.partial().omit({ company_id: true });
export type CreateBillingProfileDto = z.infer<typeof CreateBillingProfileSchema>;
export type UpdateBillingProfileDto = z.infer<typeof UpdateBillingProfileSchema>;
export const BillingProfileQuerySchema = BaseListQuerySchema.extend({ with_balance: boolish.describe('Accepted for compatibility; balances (`outstanding`, `lifetime_paid`) are always included.') });
export type BillingProfileQuery = z.infer<typeof BillingProfileQuerySchema>;

// --- Invoices ---------------------------------------------------------------------------------------------------
export const InvoiceLineSchema = z.object({
    /** Existing line of the draft (PATCH): kept in place, so time entries it bills stay linked. Lines left out are removed. */
    id: optUuid.describe('Only when updating a draft: ID of an existing line to keep and update in place (its linked time entries stay linked). Omit for new lines.'),
    product_id: optUuid.describe('Catalog product of the line. Its unit and default tax rate are used when the line sets none.'),
    price_id: optUuid.describe('Catalog price the line was taken from (for reference; `unit_amount` is what is billed).'),
    description: z.string().trim().min(1).max(1000).describe('Line description printed on the invoice.'),
    quantity: money.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Quantity, more than zero (decimal, up to 4 decimals).', example: '2.5' }),
    unit: optionalText(40).describe('Unit of measure printed after the quantity, e.g. `h`.'),
    unit_amount: money.meta({ description: 'Price per unit as a decimal in the invoice currency (may be negative for a discount line).', example: '80.00' }),
    discount_amount: moneyPos.optional().meta({ description: 'Amount deducted from the line before tax. Default: 0.', example: '0' }),
    tax_rate_id: optUuid.describe('Tax rate of the line. Overrides `tax_percent` and the product default rate.'),
    /** Explicit percentage when no tax rate is chosen. */
    tax_percent: percent.nullable().optional().meta({ description: 'Tax percentage when no `tax_rate_id` is chosen (tax-exclusive). Default: the product default rate, else 0.', example: '24' }),
    milestone_id: optUuid.describe('Project milestone this line bills.'),
    adjustment_amount: money.optional().meta({ description: 'Write-off (negative) or write-up (positive) added to the line before tax. A non-zero or changed value needs `finance.adjustments.manage`.', example: '-40.00' }),
    adjustment_reason: optionalText(500).describe('Why the adjustment was made.'),
    period_start: dateStr.nullable().optional().meta({ description: 'First day of the service period of the line (YYYY-MM-DD).', example: '2026-11-01' }),
    period_end: dateStr.nullable().optional().meta({ description: 'Last day of the service period of the line (YYYY-MM-DD).', example: '2026-11-30' }),
});
export type InvoiceLineDto = z.infer<typeof InvoiceLineSchema>;

export const CreateInvoiceSchema = z.object({
    billing_profile_id: uuid.describe('Billing profile (customer) to invoice. Cannot change after creation.'),
    project_id: optUuid.describe('Project the invoice belongs to.'),
    contract_id: optUuid.describe('Contract the invoice belongs to.'),
    subscription_id: optUuid.describe('Subscription the invoice belongs to; marks the invoice as recurring.'),
    /** Source proposal (03) and the exact version the lines came from (GET /finance/invoices/proposal-sources). */
    proposal_id: optUuid.describe('Proposal the lines came from (see the proposal sources endpoint). It must be addressed to the same customer.'),
    proposal_version_id: optUuid.describe('Exact proposal version the lines came from. Only stored together with `proposal_id`.'),
    branch_id: optUuid.describe('Branch the invoice belongs to (used for scope, approval rules and payment routing).'),
    billing_model: z.nativeEnum(BillingModel).nullable().optional().describe('How the work is billed, for reporting.'),
    currency: currency.optional().meta({ description: 'Invoice currency. Default: the billing profile currency.', example: 'EUR' }),
    issue_date: dateStr.nullable().optional().meta({ description: 'Issue date (YYYY-MM-DD). Default: the date the invoice is finalized.', example: '2026-12-01' }),
    due_date: dateStr.nullable().optional().meta({ description: 'Due date (YYYY-MM-DD). Default: issue date plus the payment terms of the template or billing profile.', example: '2026-12-31' }),
    period_start: dateStr.nullable().optional().describe('First day of the billed period (YYYY-MM-DD).'),
    period_end: dateStr.nullable().optional().describe('Last day of the billed period (YYYY-MM-DD).'),
    coupon_id: optUuid.describe('Coupon to apply. It must be active, valid today, have redemptions left and match the currency for fixed discounts.'),
    collection_method: z.nativeEnum(CollectionMethod).optional().describe('`SEND_INVOICE`: the customer pays the sent invoice. `CHARGE_AUTOMATICALLY`: charge a saved payment method.'),
    accepted_methods: z.array(z.nativeEnum(PaymentMethodType)).max(7).optional().describe('Payment methods offered to the customer.'),
    notes: optionalText(5000).describe('Notes printed on the invoice (Markdown). Default: from the invoice template.'),
    payment_instructions: optionalText(2000).describe('Payment instructions printed under "How to pay" (Markdown), e.g. bank details. Default: from the invoice template.'),
    footer: optionalText(2000).describe('Footer printed at the bottom of the invoice. Default: from the invoice template.'),
    template_id: optUuid.describe('Invoice template providing defaults. Default: the organization default template.'),
    provider_connection_id: optUuid.describe('Payment provider connection to use for online payment of this invoice.'),
    scheduled_send_at: z.string().datetime().nullable().optional().meta({ description: 'ISO 8601 date-time. When it is in the future at finalization, the invoice becomes `SCHEDULED` and opens at that time.', example: '2026-12-01T08:00:00Z' }),
    lines: z.array(InvoiceLineSchema).min(1).max(200).describe('Invoice lines (1 to 200). On update they replace the existing lines; see the line `id` field.'),
});
export const UpdateInvoiceSchema = CreateInvoiceSchema.partial().omit({ billing_profile_id: true });
export type CreateInvoiceDto = z.infer<typeof CreateInvoiceSchema>;
export type UpdateInvoiceDto = z.infer<typeof UpdateInvoiceSchema>;

/**
 * 08 "Project Billing" / 18 §7 — bill approved, billable, uninvoiced time entries (ids from GET /time/unbilled/entries).
 * One line per project (default), per project + activity, or per entry, each at the entries' snapshotted billing rate.
 * `AddTimeToInvoiceSchema` puts them on an existing draft (POST /finance/invoices/:id/time); `InvoiceFromTimeSchema`
 * creates a new draft for the customer's billing profile (POST /finance/invoices/from-time).
 */
export const AddTimeToInvoiceSchema = z.object({
    entry_ids: z.array(uuid).min(1).max(1000).describe('IDs of approved, billable, not yet invoiced time entries (1 to 1000), all on projects of the invoiced customer.'),
    group_by: z.enum(['project', 'activity', 'entry']).default('project').describe('How entries become lines: one line per `project` (default), per project and `activity`, or one per `entry`. A different billing rate always starts a new line.'),
});
export const InvoiceFromTimeSchema = AddTimeToInvoiceSchema.extend({
    billing_profile_id: uuid.describe('Billing profile (customer) to invoice.'),
    issue_date: dateStr.nullable().optional().describe('Issue date of the new draft (YYYY-MM-DD). Default: the date it is finalized.'),
});
export type AddTimeToInvoiceDto = z.infer<typeof AddTimeToInvoiceSchema>;
export type InvoiceFromTimeDto = z.infer<typeof InvoiceFromTimeSchema>;

export const InvoiceQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(InvoiceStatus)).meta({ description: 'One or more invoice statuses, comma-separated.', example: 'OPEN,OVERDUE' }),
    company_id: z.string().uuid().optional().describe('Only invoices of this CRM company.'),
    billing_profile_id: z.string().uuid().optional().describe('Only invoices of this billing profile.'),
    project_id: z.string().uuid().optional().describe('Only invoices of this project.'),
    subscription_id: z.string().uuid().optional().describe('Only invoices of this subscription.'),
    from: dateStr.optional().meta({ description: 'Issue date on or after this day (YYYY-MM-DD).', example: '2026-01-01' }),
    to: dateStr.optional().meta({ description: 'Issue date on or before this day (YYYY-MM-DD).', example: '2026-12-31' }),
    overdue: boolish.describe('`true` returns only `OVERDUE` invoices.'),
    needs_approval: boolish.describe('`true` returns only drafts that are not approved yet.'),
});
export type InvoiceQuery = z.infer<typeof InvoiceQuerySchema>;
export const ProposalSourcesQuerySchema = z.object({ billing_profile_id: uuid.describe('Billing profile whose company proposals are listed.') });

export const SendInvoiceSchema = z.object({
    to: z.array(z.string().email()).max(10).optional().describe('Recipient e-mail addresses (up to 10). Default: the billing e-mail of the profile.'),
    message: optionalText(5000).describe('Personal message added to the e-mail.'),
    create_payment_link: z.boolean().optional().describe('Accepted but currently not used; create an online payment link with the invoice checkout endpoint.'),
});
export type SendInvoiceDto = z.infer<typeof SendInvoiceSchema>;
export const ApproveSchema = z.object({ comment: optionalText(1000).describe('Optional comment stored with the approval.') });
export const ReasonSchema = z.object({ reason: z.string().trim().min(1).max(1000).describe('Reason, stored in the audit trail.') });
export const WriteOffSchema = z.object({ reason: z.string().trim().min(1).max(1000).describe('Reason for the write-off.'), amount: moneyPos.optional().describe('Amount to write off. Default: the full amount due.') });
export type WriteOffDto = z.infer<typeof WriteOffSchema>;
export const RemindSchema = z.object({ message: optionalText(5000).describe('Personal message added to the reminder e-mail.') });

// --- Payments --------------------------------------------------------------------------------------------------------
export const AllocationSchema = z.object({
    invoice_id: uuid.describe('Open invoice of the same customer and currency.'),
    amount: moneyPos.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Amount allocated to the invoice, more than zero and at most its amount due.', example: '250.00' }),
});
export const RecordPaymentSchema = z.object({
    billing_profile_id: optUuid.describe('Customer who paid. Default: the billing profile of the first allocated invoice.'),
    method_type: z.nativeEnum(PaymentMethodType).optional().describe('How the money was paid. Default: `BANK_TRANSFER`.'),
    provider: z.enum([PaymentProvider.MANUAL, PaymentProvider.BANK]).optional().describe('`BANK` or `MANUAL`. Default: `BANK` for bank transfers, else `MANUAL`.'),
    currency: currency.optional().meta({ description: 'Payment currency. Default: the currency of the first allocated invoice, else the profile currency.', example: 'EUR' }),
    amount: moneyPos.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Amount received, more than zero (rounded to 2 decimals).', example: '1240.00' }),
    fee_amount: moneyPos.optional().meta({ description: 'Bank or processing fee deducted from the amount. Default: 0.', example: '0' }),
    tax_amount: moneyPos.optional().describe('VAT share of the payment booked in the ledger. Default: the tax share of the allocated invoices.'),
    received_at: dateStr.optional().meta({ description: 'Date the money was received (YYYY-MM-DD). Default: now.', example: '2026-12-15' }),
    reference: optionalText(200).describe('Bank reference or receipt number.'),
    kind: z.enum(['deposit', 'milestone', 'invoice', 'subscription', 'one_time']).nullable().optional().describe('What the payment is for. Default: `invoice` with allocations, else `one_time`.'),
    allocations: z.array(AllocationSchema).max(50).optional().describe('Invoices the payment pays, with the amount for each (up to 50). The total cannot exceed `amount`.'),
    notes: optionalText(2000).describe('Internal notes, stored in the payment metadata.'),
});
export type RecordPaymentDto = z.infer<typeof RecordPaymentSchema>;
/** Shortcut on an invoice: amount defaults to the amount due. */
export const InvoicePaymentSchema = z.object({
    amount: moneyPos.optional().meta({ description: 'Amount received. Default: the full amount due of the invoice.', example: '500.00' }),
    method_type: z.nativeEnum(PaymentMethodType).optional().describe('How the money was paid. Default: `BANK_TRANSFER`.'),
    received_at: dateStr.optional().describe('Date the money was received (YYYY-MM-DD). Default: now.'),
    reference: optionalText(200).describe('Bank reference or receipt number.'),
    fee_amount: moneyPos.optional().describe('Bank or processing fee deducted from the amount. Default: 0.'),
});
export type InvoicePaymentDto = z.infer<typeof InvoicePaymentSchema>;
export const PaymentQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(PaymentStatus)).meta({ description: 'One or more payment statuses, comma-separated.', example: 'SUCCEEDED,PARTIALLY_REFUNDED' }),
    provider: z.nativeEnum(PaymentProvider).optional().describe('Only payments through this provider.'),
    billing_profile_id: z.string().uuid().optional().describe('Only payments of this billing profile.'),
    company_id: z.string().uuid().optional().describe('Only payments of the billing profile of this CRM company.'),
    from: dateStr.optional().describe('Received on or after this day (YYYY-MM-DD).'),
    to: dateStr.optional().describe('Received on or before this day (YYYY-MM-DD, inclusive).'),
    unallocated: boolish.describe('`true` returns only payments not allocated to any invoice.'),
});
export type PaymentQuery = z.infer<typeof PaymentQuerySchema>;
export const RefundSchema = z.object({
    amount: moneyPos.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Amount to refund, more than zero and at most the refundable amount minus pending refunds.', example: '100.00' }),
    reason: z.string().trim().min(1).max(500).describe('Reason for the refund, also sent to the provider for online payments.'),
});
export type RefundDto = z.infer<typeof RefundSchema>;

// --- Credit notes ----------------------------------------------------------------------------------------------------
export const CreditLineSchema = z.object({
    description: z.string().min(1).max(500).describe('Line description.'),
    quantity: money.optional().describe('Quantity. Default: 1.'),
    unit_amount: money.meta({ description: 'Net amount per unit credited, in the invoice currency.', example: '100.00' }),
    tax_percent: percent.optional().describe('Tax percentage added to the line. Default: 0.'),
});
export const CreateCreditNoteSchema = z.object({
    invoice_id: uuid.describe('Finalized invoice to credit.'),
    reason: z.string().trim().min(1).max(1000).describe('Reason for the credit, printed on the credit note.'),
    /** Omit to credit the full invoice. */
    lines: z.array(CreditLineSchema).max(100).optional().describe('Lines to credit (up to 100). Omit to credit every line of the invoice.'),
    issue: z.boolean().optional().describe('Issue the credit note (assign its number) right away. Default: keep it as a draft.'),
});
export type CreateCreditNoteDto = z.infer<typeof CreateCreditNoteSchema>;
export const CreditNoteQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.enum(['DRAFT', 'ISSUED', 'APPLIED', 'VOID'])).meta({ description: 'One or more credit note statuses, comma-separated.', example: 'ISSUED,APPLIED' }),
    invoice_id: z.string().uuid().optional().describe('Only credit notes of this invoice.'),
});
export type CreditNoteQuery = z.infer<typeof CreditNoteQuerySchema>;

// --- Subscriptions ----------------------------------------------------------------------------------------------------
export const SubscriptionItemSchema = z.object({
    product_id: optUuid.describe('Catalog product. Its name is the default description.'),
    price_id: optUuid.describe('Catalog price, in the subscription currency. Provides the amount, interval, trial and setup fee defaults.'),
    description: optionalText(500).describe('Line description on the invoices. Default: the product name.'),
    quantity: money.optional().describe('Quantity per period. Default: 1.'),
    unit_amount: moneyPos.optional().meta({ description: 'Amount per unit and period. Default: the price `unit_amount`. Required when no `price_id` is given.', example: '99.00' }),
});
export const CreateSubscriptionSchema = z.object({
    billing_profile_id: uuid.describe('Billing profile (customer) of the subscription.'),
    project_id: optUuid.describe('Project the subscription belongs to.'),
    contract_id: optUuid.describe('Contract the subscription belongs to.'),
    currency: currency.optional().describe('Subscription currency. Default: the billing profile currency.'),
    interval: z.nativeEnum(BillingInterval).optional().describe('Billing interval. Default: from the first recurring price, else `MONTH`.'),
    interval_count: z.number().int().min(1).max(36).optional().describe('Intervals per period. Default: from the first recurring price, else 1.'),
    collection_method: z.nativeEnum(CollectionMethod).optional().describe('How period invoices are collected. Default: `SEND_INVOICE`.'),
    coupon_id: optUuid.describe('Coupon applied to every period invoice.'),
    start_date: dateStr.optional().meta({ description: 'Start date (YYYY-MM-DD). Default: today.', example: '2027-01-01' }),
    trial_days: z.number().int().min(0).max(365).optional().describe('Free trial length in days; the first period starts after it. Default: the longest trial of the item prices.'),
    setup_fee: moneyPos.nullable().optional().describe('One-time setup fee billed on the first invoice. Default: the sum of the item price setup fees.'),
    provider_connection_id: optUuid.describe('Payment provider connection for online payment of the period invoices.'),
    items: z.array(SubscriptionItemSchema).min(1).max(50).describe('What the subscription bills each period (1 to 50 items).'),
});
export type CreateSubscriptionDto = z.infer<typeof CreateSubscriptionSchema>;
export const ChangePlanSchema = z.object({
    items: z.array(SubscriptionItemSchema).min(1).max(50).describe('New items; they replace all current items.'),
    interval: z.nativeEnum(BillingInterval).optional().describe('New billing interval. Default: unchanged.'),
    interval_count: z.number().int().min(1).max(36).optional().describe('New number of intervals per period. Default: unchanged.'),
});
export type ChangePlanDto = z.infer<typeof ChangePlanSchema>;
export const CancelSubscriptionSchema = z.object({
    at: z.enum(['now', 'period_end', 'date']).optional().describe('When to cancel: `now`, at the end of the current period (`period_end`, default), or on `date`.'),
    date: dateStr.optional().meta({ description: 'Cancellation date (YYYY-MM-DD) when `at` is `date`.', example: '2027-03-31' }),
    reason: optionalText(1000).describe('Why the customer cancels.'),
});
export type CancelSubscriptionDto = z.infer<typeof CancelSubscriptionSchema>;
export const PauseSubscriptionSchema = z.object({ resume_at: dateStr.nullable().optional().meta({ description: 'Date (YYYY-MM-DD) the daily billing job resumes the subscription. Omit to pause until resumed by hand.', example: '2027-02-01' }) });
export const SubscriptionQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(SubscriptionStatus)).meta({ description: 'One or more subscription statuses, comma-separated.', example: 'ACTIVE,PAST_DUE' }),
    company_id: z.string().uuid().optional().describe('Only subscriptions of this CRM company.'),
    billing_profile_id: z.string().uuid().optional().describe('Only subscriptions of this billing profile.'),
});
export type SubscriptionQuery = z.infer<typeof SubscriptionQuerySchema>;

// --- Payment links, dunning, approvals ------------------------------------------------------------------------------
export const CreatePaymentLinkSchema = z.object({
    title: z.string().trim().min(1).max(160).describe('Title shown on the payment page. Ignored with `invoice_id` ("Invoice <number>" is used).'),
    description: optionalText(1000).describe('Description shown on the payment page.'),
    invoice_id: optUuid.describe('Create a single-use checkout for the amount due of this invoice. The other amount fields are then ignored.'),
    price_id: optUuid.describe('Catalog price whose amount and currency are used when `amount` / `currency` are omitted.'),
    billing_profile_id: optUuid.describe('Customer the link is for; payments through it are recorded for this profile.'),
    amount: moneyPos.nullable().optional().meta({ description: 'Amount to collect, more than zero. Default: the price amount.', example: '150.00' }),
    currency: currency.optional().describe('Currency of the amount. Default: the price currency.'),
    allow_custom_amount: z.boolean().optional().describe('Accepted but currently not used: links always collect a fixed amount.'),
    provider_connection_id: optUuid.describe('Payment provider connection to use. Default: routed by currency.'),
    accepted_methods: z.array(z.nativeEnum(PaymentMethodType)).max(7).optional().describe('Payment methods offered on the page.'),
    expires_at: z.string().datetime().nullable().optional().describe('ISO 8601 date-time after which the link expires. Default: the provider session expiry.'),
    max_uses: z.number().int().min(1).nullable().optional().describe('Number of payments after which the link becomes `COMPLETED`. Default: unlimited.'),
});
export type CreatePaymentLinkDto = z.infer<typeof CreatePaymentLinkSchema>;
export const PaymentLinkQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(PaymentLinkStatus).optional().describe('Only links with this status.'),
    invoice_id: z.string().uuid().optional().describe('Only links of this invoice.'),
});
export type PaymentLinkQuery = z.infer<typeof PaymentLinkQuerySchema>;

export const DunningStepSchema = z.object({
    offset_days: z.number().int().min(-60).max(365).describe('Days after the due date the step runs (negative: before the due date).'),
    action: z.nativeEnum(DunningAction).describe('What the step does: send a reminder (`REMINDER`, `RETRY_PAYMENT`, `NOTIFY_OWNER`), write the invoice off (`MARK_UNCOLLECTIBLE`), or pause or cancel its subscription.'),
    template_key: z.string().max(80).optional().describe('Key of the e-mail template to use for the reminder.'),
});
export const DunningPolicySchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Policy name, unique in your organization.'),
    is_default: z.boolean().optional().describe('Make this the default policy for customers without one. Clears the flag on the others. Default: `false`.'),
    steps: z.array(DunningStepSchema).min(1).max(20).describe('Steps (1 to 20); stored sorted by `offset_days`.'),
    max_payment_retries: z.number().int().min(0).max(10).optional().describe('Maximum automatic payment retries. Default: 3.'),
});
export type DunningPolicyDto = z.infer<typeof DunningPolicySchema>;

export const ApprovalStepSchema = z.object({
    step: z.number().int().min(1).optional().describe('Step number. Default: the position in the list (1-based).'),
    name: z.string().max(120).optional().describe('Label of the step, e.g. "Finance manager".'),
    approver: z.object({
        membership_id: z.string().uuid().optional().describe('Member who must approve this step.'),
        role_id: z.string().uuid().optional().describe('Role whose members may approve this step.'),
    }).optional().describe('Who approves the step. Omit to let anyone with the approve permission approve it.'),
});
export const ApprovalRuleSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Rule name.'),
    entity_type: z.nativeEnum(FinanceApprovalEntityType).describe('Kind of item the rule applies to.'),
    record_type: z.nativeEnum(LedgerRecordType).nullable().optional().describe('For `LEDGER_RECORD` rules: only income or only expense records. Default: both.'),
    min_amount: moneyPos.optional().meta({ description: 'Lowest amount (inclusive) the rule applies to. Default: 0.', example: '1000' }),
    max_amount: moneyPos.nullable().optional().describe('Highest amount (inclusive) the rule applies to. Default: no upper limit.'),
    currency: currency.nullable().optional().describe('Only items in this currency. Default: any currency.'),
    branch_id: optUuid.describe('Only items of this branch. Default: any branch.'),
    steps: z.array(ApprovalStepSchema).min(1).max(5).describe('Approval steps, approved in order (1 to 5).'),
    require_distinct_user: z.boolean().optional().describe('The person who created or requested the item cannot approve it. Default: `true`.'),
    priority: z.number().int().min(0).max(10000).optional().describe('When several rules match, the lowest priority wins. Default: 100.'),
    enabled: z.boolean().optional().describe('Whether the rule is applied. Default: `true`.'),
});
export type ApprovalRuleDto = z.infer<typeof ApprovalRuleSchema>;

// --- Providers --------------------------------------------------------------------------------------------------------
export const ConnectProviderSchema = z.object({
    provider: z.enum([PaymentProvider.STRIPE, PaymentProvider.VIVA_WALLET]).describe('Payment provider. Only `STRIPE` can be connected for now.'),
    display_name: z.string().trim().min(1).max(120).describe('Name of the connection shown in the app, e.g. "Stripe EU".'),
    mode: z.enum(['live', 'test']).optional().describe('Live or test mode. Default: `test` for `sk_test_`/`rk_test_` keys, else `live`.'),
    /** Reuse credentials already saved in Admin → Integrations … */
    integration_connection_id: optUuid.describe('Reuse Stripe credentials already saved as an integration connection of your organization. Send this or `credentials`.'),
    /** … or enter them here once (write-only, stored encrypted in an IntegrationConnection). */
    credentials: z.object({
        secret_key: z.string().min(10).max(300).describe('Secret or restricted API key. Write-only: verified, stored encrypted, never returned.'),
        webhook_signing_secret: z.string().max(300).optional().describe('Signing secret of the webhook endpoint you registered at the provider, used to verify incoming events.'),
        publishable_key: z.string().max(300).optional().describe('Publishable key, for client-side payment forms.'),
    }).optional().describe('API keys of your provider account. Send this or `integration_connection_id`.'),
    currencies: z.array(currency).max(20).optional().describe('Currencies the connection collects. Empty: any currency.'),
    method_types: z.array(z.nativeEnum(PaymentMethodType)).max(7).optional().describe('Payment methods the connection collects. Empty: any method.'),
    priority: z.number().int().min(0).max(1000).optional().describe('Routing priority; lower values are tried first. Default: 100.'),
    is_default: z.boolean().optional().describe('Make this the default connection of its mode. Default: `true` for the first connection of a mode.'),
    branch_id: optUuid.describe('Branch whose invoices are routed to this connection first.'),
    ledger_payment_method_id: optUuid.describe('Ledger payment method (bank account) where payouts of this connection land.'),
});
export type ConnectProviderDto = z.infer<typeof ConnectProviderSchema>;
export const UpdateProviderSchema = ConnectProviderSchema.partial().omit({ provider: true, integration_connection_id: true });
export type UpdateProviderDto = z.infer<typeof UpdateProviderSchema>;
export const CheckoutSchema = z.object({
    provider_connection_id: optUuid.describe('Payment provider connection to use. Default: routed (invoice connection, profile preference, then currency and branch).'),
    success_url: z.string().url().optional().describe('Where the customer lands after paying. Default: the invoice page in the app.'),
    cancel_url: z.string().url().optional().describe('Where the customer lands after cancelling. Default: the invoice page in the app.'),
});
export type CheckoutDto = z.infer<typeof CheckoutSchema>;

// --- Dashboard & reports ------------------------------------------------------------------------------------------------
export const FinanceRangeSchema = z.object({
    from: dateStr.optional().meta({ description: 'Start of the range (YYYY-MM-DD). Default for reports: 1 January of the current year.', example: '2026-01-01' }),
    to: dateStr.optional().meta({ description: 'End of the range, inclusive (YYYY-MM-DD). Default for reports: today.', example: '2026-12-31' }),
    branch_id: z.string().uuid().optional().describe('Only invoices of this branch.'),
    connection_id: z.string().uuid().optional().describe('Dashboard only: only payments through this payment provider connection.'),
    format: z.enum(['json', 'csv']).optional().describe('Not used by these endpoints; use the export endpoint for CSV.'),
});
export type FinanceRange = z.infer<typeof FinanceRangeSchema>;

export const ProjectBillingSchema = z.object({
    billing_model: z.nativeEnum(BillingModel).describe('How the project is billed.'),
    currency: currency.nullable().optional().describe('Currency of the project amounts.'),
    fixed_amount: moneyPos.nullable().optional().describe('Total price of a fixed-price project.'),
    retainer_interval: z.nativeEnum(BillingInterval).nullable().optional().describe('Interval of a retainer.'),
    hourly_rate: moneyPos.nullable().optional().describe('Hourly rate for time and materials.'),
    default_product_id: optUuid.describe('Product used for invoice lines of this project.'),
    auto_invoice_milestones: z.boolean().optional().describe('Create invoices automatically when milestones are completed.'),
    auto_invoice_time: z.boolean().optional().describe('Invoice approved time automatically.'),
    billing_interval: z.nativeEnum(BillingInterval).nullable().optional().describe('How often the project is invoiced.'),
    billing_day: z.number().int().min(1).max(31).nullable().optional().describe('Day of the month invoices are created.'),
    budget_alert_percent: z.number().int().min(1).max(200).nullable().optional().describe('Percentage of the budget at which an alert is raised.'),
});
export type ProjectBillingDto = z.infer<typeof ProjectBillingSchema>;

export const AllocatePaymentSchema = z.object({ allocations: z.array(AllocationSchema).min(1).max(50).describe('Invoices to allocate to, with the amount for each (1 to 50).') });
export type AllocatePaymentDto = z.infer<typeof AllocatePaymentSchema>;
export const RefundQuerySchema = z.object({ status: z.nativeEnum(RefundStatus).optional().describe('Only refunds with this status.') });
export type RefundQuery = z.infer<typeof RefundQuerySchema>;

// Path parameter `:action`
export const CouponActionSchema = z.enum(['activate', 'deactivate']);
export type CouponAction = z.infer<typeof CouponActionSchema>;
export const CreditNoteActionSchema = z.enum(['issue', 'apply', 'void']);
export type CreditNoteAction = z.infer<typeof CreditNoteActionSchema>;
