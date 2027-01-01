import { z } from 'zod';
import {
    BillingInterval, ExpenseClaimStatus, FinancialPeriodStatus, FinancialPeriodType, LedgerAttachmentKind, LedgerBudgetScope, LedgerBudgetStatus,
    LedgerCategoryKind, LedgerImportStatus, LedgerInsightKind, LedgerInsightStatus, LedgerPaymentStatus, LedgerPlLine, LedgerRecordSource, LedgerRecordStatus,
    LedgerRecordType, LedgerReportBasis, LedgerSettlementKind, LedgerVatTreatment, PaymentMethodType, RecurringExpenseStatus, TaxBehavior,
} from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { optionalText } from '@/shared/utils/zod/zod-fields.utils';

/** One schema per action, shared by REST bodies (ZodBodyPipe) and MCP tools (roles-and-permissions rule §5). */
export const money = z.union([z.number(), z.string().regex(/^-?\d+(\.\d{1,4})?$/, 'must be a decimal amount')]).transform((v) => String(v));
export const moneyPos = money.refine((v) => Number(v) >= 0, 'must be zero or more');
export const percent = z.union([z.number(), z.string()]).transform((v) => String(v)).refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100, 'must be between 0 and 100');
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'must be a date (YYYY-MM-DD)');
export const currency = z.string().length(3).transform((v) => v.toUpperCase());
const uuid = z.string().uuid();
const optUuid = uuid.nullable().optional();
// --- Settings ----------------------------------------------------------------------------
export const UpdateLedgerSettingsSchema = z.object({
    reporting_currency: currency.nullable().optional().meta({ description: 'Currency all ledger reports are shown in. `null` uses the organization currency.', example: 'EUR' }),
    default_income_tax_rate_id: optUuid.describe('Tax rate used for new income records when nothing else sets one.'),
    default_expense_tax_rate_id: optUuid.describe('Tax rate used for new expense records when nothing else sets one.'),
    default_pricing_mode: z.nativeEnum(TaxBehavior).optional().describe('Whether amounts entered on new records are net (`EXCLUSIVE`) or gross (`INCLUSIVE`) by default.'),
    fiscal_year_start_month: z.number().int().min(1).max(12).optional().describe('First month of the fiscal year (1 = January). Used for budgets and generated periods.'),
    approval_threshold_amount: money.nullable().optional().meta({ description: 'Records with a gross amount above this need approval before they are posted. `null`: no threshold.', example: '5000' }),
    require_approval_for_imports: z.boolean().optional().describe('Records created from invoice imports always need approval.'),
    auto_sync_invoices: z.boolean().optional().describe('Create and update income records automatically from finalized invoices.'),
    auto_sync_payments: z.boolean().optional().describe('Record invoice payments on their income records automatically.'),
    auto_sync_subscriptions: z.boolean().optional().describe('Create and update income records (source `SUBSCRIPTION_SYNC`) automatically from finalized subscription invoices. `auto_sync_invoices` covers all other invoices.'),
    auto_categorize_suppliers: z.boolean().optional().describe('Prefill the category of imports from the supplier profile, and learn it when imports are approved.'),
    duplicate_detection_enabled: z.boolean().optional().describe('Flag imports of the same file as duplicates and include suspected duplicate expenses in insight detection.'),
    upcoming_expense_reminder_days: z.number().int().min(0).max(90).optional().describe('Days before the due date to remind members who can read expenses about unpaid expense records and recurring expenses (in-app notification, daily at 07:00 UTC, one per item). `0` turns the reminders off.'),
    overdue_check_enabled: z.boolean().optional().describe('Notify members who can read income or expenses when records in their scope become overdue (daily). The `OVERDUE` payment status itself always follows the due date.'),
    monthly_summary_enabled: z.boolean().optional().describe("On the 1st of each month, send last month's income, expenses, net profit, VAT and open balances to members with organization-wide `finance.profit_loss.read`."),
    ai_enabled: z.boolean().optional().describe("Read uploaded invoices with your organization's AI connection and include AI checks in insight detection."),
    ai_auto_categorize: z.boolean().optional().describe("With `ai_enabled`, new expense records without a category are categorized with your organization's AI connection every 10 minutes. The suggestion is stored in `ai_suggestions.category` and applied when the model is at least 60% sure."),
});
export type UpdateLedgerSettingsDto = z.infer<typeof UpdateLedgerSettingsSchema>;

// --- Categories & payment methods --------------------------------------------------------
export const CreateLedgerCategorySchema = z.object({
    kind: z.nativeEnum(LedgerCategoryKind).describe('`INCOME` or `EXPENSE`. Cannot change later.'),
    name: z.string().trim().min(1).max(120).describe('Category name.'),
    parent_category_id: optUuid.describe('Parent category, to create a subcategory. Categories have at most two levels.'),
    description: optionalText(500).describe('Description shown in pickers.'),
    color: z.string().max(32).nullable().optional().describe('Display color, e.g. a hex code.'),
    pl_line: z.nativeEnum(LedgerPlLine).nullable().optional().describe('Line of the profit and loss report the category belongs to.'),
    default_tax_rate_id: optUuid.describe('Tax rate prefilled on new records in this category.'),
    default_vat_treatment: z.nativeEnum(LedgerVatTreatment).nullable().optional().describe('VAT treatment prefilled on new records in this category.'),
    is_operating: z.boolean().optional().describe('Counts toward operating expenses in reports. Default: `true`.'),
    sort_order: z.number().int().optional().describe('Position in lists; lower comes first.'),
});
export const UpdateLedgerCategorySchema = CreateLedgerCategorySchema.partial().omit({ kind: true });
export type CreateLedgerCategoryDto = z.infer<typeof CreateLedgerCategorySchema>;
export type UpdateLedgerCategoryDto = z.infer<typeof UpdateLedgerCategorySchema>;
export const LedgerCategoryQuerySchema = z.object({ kind: z.nativeEnum(LedgerCategoryKind).optional().describe('Only income or only expense categories. Default: both.'), archived: boolish.describe('`true` includes archived categories.') });
export type LedgerCategoryQuery = z.infer<typeof LedgerCategoryQuerySchema>;

export const CreateLedgerPaymentMethodSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Name, e.g. "Main bank account" or "Petty cash".'),
    type: z.nativeEnum(PaymentMethodType).optional().describe('Kind of payment method.'),
    track_balance: z.boolean().optional().describe('Show the live balance of this method in the cash position. Default: `false`.'),
    currency: currency.nullable().optional().meta({ description: 'Currency of the account.', example: 'EUR' }),
    iban_last4: z.string().regex(/^\d{4}$/).nullable().optional().meta({ description: 'Last 4 digits of the account IBAN, for display.', example: '1234' }),
    opening_balance: money.nullable().optional().meta({ description: 'Balance on `opening_date`, as a decimal.', example: '10000.00' }),
    opening_date: dateStr.nullable().optional().describe('Date of the opening balance (YYYY-MM-DD).'),
    is_default: z.boolean().optional().describe('Use this method by default. Clears the flag on the other methods.'),
});
export const UpdateLedgerPaymentMethodSchema = CreateLedgerPaymentMethodSchema.partial();
export type CreateLedgerPaymentMethodDto = z.infer<typeof CreateLedgerPaymentMethodSchema>;
export type UpdateLedgerPaymentMethodDto = z.infer<typeof UpdateLedgerPaymentMethodSchema>;

// --- Records ------------------------------------------------------------------------------
export const LedgerLineItemSchema = z.object({
    description: z.string().min(1).max(500).describe('Line description.'),
    quantity: money.optional().describe('Quantity.'),
    unit_price: money.optional().describe('Price per unit.'),
    net: money.optional().describe('Net amount of the line.'),
    vat: money.optional().describe('VAT amount of the line.'),
    gross: money.optional().describe('Gross amount of the line.'),
});

const RecordFields = {
    description: z.string().trim().min(1).max(500).describe('What the income or expense is for.'),
    category_id: optUuid.describe('Category of the record (of the same kind as the record type).'),
    subcategory_id: optUuid.describe('Subcategory; must be a child of `category_id`.'),
    reference_number: optionalText(120).describe('Supplier invoice number, receipt number or other reference.'),
    transaction_date: dateStr.meta({ description: 'Date of the transaction (YYYY-MM-DD). Decides the period and accrual reporting.', example: '2026-12-15' }),
    due_date: dateStr.nullable().optional().describe('Payment due date (YYYY-MM-DD). Default: from the supplier payment terms, when set.'),
    payment_date: dateStr.nullable().optional().describe('Payment date (YYYY-MM-DD), used with `mark_paid`.'),
    currency: currency.optional().meta({ description: 'Currency of the amounts. Default: the reporting currency.', example: 'EUR' }),
    fx_rate: money.nullable().optional().meta({ description: 'Exchange rate to the reporting currency, used in reports. Default: 1 when the currency is the reporting currency.', example: '1.08' }),
    /** Entered amount: net for EXCLUSIVE pricing, gross for INCLUSIVE. */
    net_amount: moneyPos.optional().meta({ description: 'Net amount (decimal). Send this or `gross_amount`; with only a net amount the VAT is added on top.', example: '100.00' }),
    gross_amount: moneyPos.optional().meta({ description: 'Gross amount including VAT (decimal). With only a gross amount the VAT is extracted.', example: '124.00' }),
    vat_percent: percent.optional().meta({ description: 'VAT percentage. Default: from the tax rate, supplier, category or settings.', example: '24' }),
    /** Only with amounts_overridden: authorized manual VAT. */
    vat_amount: moneyPos.optional().describe('VAT amount to book as is. Only used with `amounts_overridden: true` and `net_amount`.'),
    amounts_overridden: z.boolean().optional().describe('Keep `vat_amount` as entered instead of computing it, e.g. to match a document.'),
    tax_rate_id: optUuid.describe('Tax rate to apply when `vat_percent` is not sent.'),
    vat_treatment: z.nativeEnum(LedgerVatTreatment).optional().describe('VAT treatment. `ZERO_RATED`, `EXEMPT`, `REVERSE_CHARGE` and `OUT_OF_SCOPE` force 0% VAT.'),
    pricing_mode: z.nativeEnum(TaxBehavior).optional().describe('Whether the entered amount is net (`EXCLUSIVE`) or gross (`INCLUSIVE`). Default: from the amounts sent, else the settings.'),
    payment_method_id: optUuid.describe('Payment method (bank account, cash box) used.'),
    company_id: optUuid.describe('CRM company: the customer of an income record or the supplier of an expense.'),
    counterparty_name: optionalText(200).describe('Name of the counterparty when there is no CRM company.'),
    project_id: optUuid.describe('Project the record belongs to.'),
    contract_id: optUuid.describe('Contract the record belongs to.'),
    employee_id: optUuid.describe('Employee the record belongs to, e.g. for payroll costs.'),
    department_id: optUuid.describe('Department the record belongs to.'),
    branch_id: optUuid.describe('Branch the record belongs to.'),
    notes: optionalText(5000).describe('Internal notes.'),
    line_items: z.array(LedgerLineItemSchema).max(200).nullable().optional().describe('Optional breakdown of the document into lines (up to 200), for reference.'),
};

export const CreateLedgerRecordSchema = z
    .object({
        type: z.nativeEnum(LedgerRecordType).describe('`INCOME` or `EXPENSE`.'),
        ...RecordFields,
        /** DRAFT keeps it out of reports; POSTED posts it (or sends it to review when approval is required). */
        status: z.enum(['DRAFT', 'POSTED']).optional().describe('`POSTED` (default) posts the record, or sends it to review when approval is required. `DRAFT` keeps it out of reports.'),
        /** Record the full gross amount as paid on payment_date (or transaction_date). */
        mark_paid: z.boolean().optional().describe('Record the full gross amount as paid on `payment_date` (or the transaction date).'),
    })
    .refine((v) => v.net_amount !== undefined || v.gross_amount !== undefined, { message: 'Enter the net or gross amount', path: ['net_amount'] });
export type CreateLedgerRecordDto = z.infer<typeof CreateLedgerRecordSchema>;

export const UpdateLedgerRecordSchema = z.object({ ...RecordFields }).partial();
export type UpdateLedgerRecordDto = z.infer<typeof UpdateLedgerRecordSchema>;

export const LedgerRecordQuerySchema = BaseListQuerySchema.extend({
    type: z.nativeEnum(LedgerRecordType).optional().describe('Only income or only expense records.'),
    status: csv(z.nativeEnum(LedgerRecordStatus)).meta({ description: 'One or more record statuses, comma-separated. Voided records are only returned when you ask for them.', example: 'POSTED,PENDING_REVIEW' }),
    payment_status: csv(z.nativeEnum(LedgerPaymentStatus)).meta({ description: 'One or more payment statuses, comma-separated.', example: 'UNPAID,OVERDUE' }),
    source: csv(z.nativeEnum(LedgerRecordSource)).meta({ description: 'One or more sources, comma-separated.', example: 'MANUAL' }),
    category_id: z.string().uuid().optional().describe('Records in this category or subcategory.'),
    company_id: z.string().uuid().optional().describe('Only records of this CRM company.'),
    project_id: z.string().uuid().optional().describe('Only records of this project.'),
    branch_id: z.string().uuid().optional().describe('Only records of this branch.'),
    recurring_expense_id: z.string().uuid().optional().describe('Only records generated from this recurring expense.'),
    from: dateStr.optional().describe('Transaction date on or after this day (YYYY-MM-DD).'),
    to: dateStr.optional().describe('Transaction date on or before this day (YYYY-MM-DD).'),
    manual: boolish.describe('`true`: only records created by people (app or API). `false`: only records created automatically (billing sync, recurring expenses, claims).'),
    include_voided: boolish.describe('`true` includes voided records when no `status` is given.'),
});
export type LedgerRecordQuery = z.infer<typeof LedgerRecordQuerySchema>;

export const PostLedgerRecordSchema = z.object({ comment: optionalText(1000).describe('Optional comment stored with the approval.') });
export const RejectSchema = z.object({ reason: z.string().trim().min(1).max(1000).describe('Reason, stored in the audit trail and shown to the submitter.') });
export const VoidSchema = z.object({ reason: z.string().trim().min(1).max(1000).describe('Why the record is voided, stored on the record and in the audit trail.') });

export const CreateSettlementSchema = z.object({
    kind: z.nativeEnum(LedgerSettlementKind).optional().describe('`PAYMENT` (default), `REFUND`, `WRITE_OFF` or `ADJUSTMENT`.'),
    amount: moneyPos.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Amount in the record currency, more than zero. A payment cannot exceed the remaining amount.', example: '50.00' }),
    settled_on: dateStr.meta({ description: 'Date the money moved (YYYY-MM-DD).', example: '2026-12-20' }),
    payment_method_id: optUuid.describe('Payment method (bank account, cash box) used.'),
    reference: optionalText(200).describe('Bank or payment reference.'),
    document_id: optUuid.describe('Proof of payment stored in Files.'),
    notes: optionalText(1000).describe('Internal notes.'),
});
export type CreateSettlementDto = z.infer<typeof CreateSettlementSchema>;

export const CreateAttachmentSchema = z.object({
    document_id: uuid.describe('ID of a file already stored in Files.'),
    kind: z.nativeEnum(LedgerAttachmentKind).optional().describe('What the file is.'),
    title: optionalText(200).describe('Title shown in the attachment list. Default: the file name.'),
    is_original: z.boolean().optional().describe('Marks the file as the original source document of the record.'),
});
export type CreateAttachmentDto = z.infer<typeof CreateAttachmentSchema>;
/** Multipart fields sent next to the `file` part of `POST /ledger/records/:id/attachments/upload` (default kind RECEIPT). */
export const UploadAttachmentSchema = z.object({
    kind: z.nativeEnum(LedgerAttachmentKind).optional().describe('What the file is. Default: `RECEIPT`.'),
    title: optionalText(200).describe('Title shown in the attachment list. Default: the file name.'),
});
export type UploadAttachmentDto = z.infer<typeof UploadAttachmentSchema>;
export const AttachmentUrlQuerySchema = z.object({ disposition: z.enum(['inline', 'attachment']).optional().describe('`inline` to preview the file in a browser, `attachment` to download it. Default: `attachment`.') });

// --- Suppliers ----------------------------------------------------------------------------
export const SupplierProfileSchema = z.object({
    default_category_id: optUuid.describe('Expense category prefilled on new expenses and imports from this supplier.'),
    default_tax_rate_id: optUuid.describe('Tax rate prefilled on new expenses from this supplier.'),
    default_vat_treatment: z.nativeEnum(LedgerVatTreatment).nullable().optional().describe('VAT treatment prefilled on new expenses from this supplier.'),
    default_pricing_mode: z.nativeEnum(TaxBehavior).nullable().optional().describe('Whether amounts from this supplier are usually net or gross.'),
    payment_terms_days: z.number().int().min(0).max(365).nullable().optional().describe('Days from the transaction date to the due date on new expenses.'),
    matching_aliases: z.array(z.string().max(200)).max(20).optional().describe('Other names the supplier appears under on invoices, used to match imports (up to 20).'),
    vat_number: optionalText(40).describe('VAT number of the supplier.'),
    bank_details: z.object({ iban: z.string().max(40).optional().describe('IBAN of the supplier account.'), bank: z.string().max(120).optional().describe('Bank name.'), bic: z.string().max(20).optional().describe('BIC / SWIFT code.') }).nullable().optional().describe('Bank account of the supplier. Write-only: stored encrypted and only ever returned masked.'),
    notes: optionalText(2000).describe('Internal notes.'),
});
export type SupplierProfileDto = z.infer<typeof SupplierProfileSchema>;
export const SupplierQuerySchema = BaseListQuerySchema.extend({ category_id: z.string().uuid().optional().describe('Only suppliers whose profile has this default category.') });
export type SupplierQuery = z.infer<typeof SupplierQuerySchema>;

// --- Recurring expenses ---------------------------------------------------------------------
export const CreateRecurringExpenseSchema = z.object({
    name: z.string().trim().min(1).max(160).describe('Name, e.g. "Office rent".'),
    description: optionalText(1000).describe('Description copied to generated records.'),
    category_id: optUuid.describe('Expense category of generated records.'),
    subcategory_id: optUuid.describe('Subcategory; must be a child of `category_id`.'),
    company_id: optUuid.describe('Supplier (CRM company).'),
    project_id: optUuid.describe('Project of generated records.'),
    department_id: optUuid.describe('Department of generated records.'),
    branch_id: optUuid.describe('Branch of generated records.'),
    payment_method_id: optUuid.describe('Payment method of generated records.'),
    currency: currency.optional().describe('Currency. Default: the reporting currency.'),
    expected_net_amount: moneyPos.meta({ description: 'Expected net amount per occurrence (decimal).', example: '1500.00' }),
    vat_percent: percent.optional().describe('VAT percentage. Default: from the tax rate.'),
    tax_rate_id: optUuid.describe('Tax rate to apply.'),
    vat_treatment: z.nativeEnum(LedgerVatTreatment).optional().describe('VAT treatment of generated records.'),
    pricing_mode: z.nativeEnum(TaxBehavior).optional().describe('Whether `expected_net_amount` is net or gross.'),
    interval: z.nativeEnum(BillingInterval).optional().describe('Repeat interval. Default: `MONTH`.'),
    interval_count: z.number().int().min(1).max(36).optional().describe('Number of intervals between occurrences. Default: 1.'),
    start_date: dateStr.meta({ description: 'First occurrence (YYYY-MM-DD).', example: '2027-01-01' }),
    end_date: dateStr.nullable().optional().describe('Last possible occurrence (YYYY-MM-DD). Default: no end.'),
    day_of_month: z.number().int().min(1).max(31).nullable().optional().describe('Day of the month occurrences fall on (monthly and longer intervals).'),
    due_days: z.number().int().min(0).max(180).nullable().optional().describe('Days from the occurrence to the due date of generated records.'),
    auto_generate: z.boolean().optional().describe('Create a posted expense record automatically on each occurrence.'),
    reminder_days_before: z.number().int().min(0).max(60).nullable().optional().describe('Days before an occurrence to remind about it.'),
    notes: optionalText(2000).describe('Internal notes.'),
});
export const UpdateRecurringExpenseSchema = CreateRecurringExpenseSchema.partial();
export type CreateRecurringExpenseDto = z.infer<typeof CreateRecurringExpenseSchema>;
export type UpdateRecurringExpenseDto = z.infer<typeof UpdateRecurringExpenseSchema>;
export const RecurringQuerySchema = BaseListQuerySchema.extend({ status: csv(z.nativeEnum(RecurringExpenseStatus)).meta({ description: 'One or more statuses, comma-separated.', example: 'ACTIVE,PAUSED' }) });
export type RecurringQuery = z.infer<typeof RecurringQuerySchema>;

// --- Expense claims ----------------------------------------------------------------------------
export const ClaimLineSchema = z.object({
    expense_date: dateStr.meta({ description: 'Date of the expense (YYYY-MM-DD).', example: '2026-12-10' }),
    category_id: optUuid.describe('Expense category.'),
    project_id: optUuid.describe('Project the expense was for.'),
    description: z.string().trim().min(1).max(500).describe('What was bought.'),
    merchant: optionalText(200).describe('Where it was bought.'),
    gross_amount: moneyPos.refine((v) => Number(v) > 0, 'must be more than zero').meta({ description: 'Amount paid including VAT, more than zero, in the claim currency.', example: '42.50' }),
    vat_amount: moneyPos.optional().describe('VAT included in `gross_amount`. Default: 0.'),
    document_id: optUuid.describe('Receipt already stored in Files.'),
});
export const CreateExpenseClaimSchema = z.object({
    title: z.string().trim().min(1).max(200).describe('Claim title, e.g. "Client visit Athens".'),
    currency: currency.optional().describe('Currency of all lines. Default: the reporting currency.'),
    notes: optionalText(2000).describe('Notes for the approver.'),
    /** Claimant membership when filing for someone else — only finance users (finance.expense_claims.approve). Default: yourself. */
    membership_id: optUuid.describe('Member the claim is for, when filing for someone else (needs approval rights). Default: yourself.'),
    lines: z.array(ClaimLineSchema).min(1).max(100).describe('Expense lines (1 to 100). On update they replace all lines.'),
    submit: z.boolean().optional().describe('Submit the claim for approval right away. Default: keep it as a draft.'),
});
/** Link an existing Document (17) as the receipt of a claim line (MCP / API; the UI uploads a file instead). */
export const ClaimReceiptSchema = z.object({ document_id: uuid.describe('ID of a file already stored in Files.') });
export type ClaimReceiptDto = z.infer<typeof ClaimReceiptSchema>;
export const UpdateExpenseClaimSchema = CreateExpenseClaimSchema.partial().omit({ membership_id: true });
export type CreateExpenseClaimDto = z.infer<typeof CreateExpenseClaimSchema>;
export type UpdateExpenseClaimDto = z.infer<typeof UpdateExpenseClaimSchema>;
export const ClaimQuerySchema = BaseListQuerySchema.extend({ status: csv(z.nativeEnum(ExpenseClaimStatus)).meta({ description: 'One or more claim statuses, comma-separated.', example: 'SUBMITTED' }), mine: boolish.describe('`true` returns only your own claims, even when you can see all claims.') });
export type ClaimQuery = z.infer<typeof ClaimQuerySchema>;

// --- Supplier invoice imports (09 "Invoice Upload & Automatic Processing") -----------------------------
export const ImportQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(LedgerImportStatus)).meta({ description: 'One or more import statuses, comma-separated.', example: 'PENDING_REVIEW,FAILED' }),
    record_type: z.nativeEnum(LedgerRecordType).optional().describe('Only imports that become this record type.'),
});
export type ImportQuery = z.infer<typeof ImportQuerySchema>;
/** Multipart fields next to the `file` part of `POST /ledger/imports`, or `{document_id}` for a file already in Files (17). */
export const CreateImportSchema = z.object({
    record_type: z.nativeEnum(LedgerRecordType).optional().describe('Kind of record the document should become. Default: `EXPENSE`.'),
    document_id: uuid.optional().describe('ID of a file already stored in Files, instead of uploading `file`.'),
});
export type CreateImportDto = z.infer<typeof CreateImportSchema>;
export const ImportLineSchema = z.object({
    description: z.string().trim().min(1).max(500).describe('Line description.'),
    quantity: moneyPos.optional().describe('Quantity.'),
    unit_price: money.optional().describe('Price per unit.'),
    net_amount: money.optional().describe('Net amount of the line.'),
    vat_percent: percent.nullable().optional().describe('VAT percentage of the line.'),
    vat_amount: money.optional().describe('VAT amount of the line.'),
    gross_amount: money.optional().describe('Gross amount of the line.'),
});
export const PaymentInfoSchema = z.object({
    iban: optionalText(64).describe('IBAN to pay to, as printed on the invoice.'), bank: optionalText(200).describe('Bank name.'), reference: optionalText(200).describe('Payment reference to use.'), terms: optionalText(200).describe('Payment terms as printed, e.g. "30 days net".'), method: optionalText(100).describe('Payment method as printed, e.g. "Bank transfer".'),
});
/** Reviewer edits of the extracted values (every field is editable; `lines` replaces all lines). */
export const UpdateImportSchema = z.object({
    record_type: z.nativeEnum(LedgerRecordType).optional().describe('Kind of record the document becomes.'),
    supplier_name: optionalText(200).describe('Supplier name as printed.'),
    supplier_vat_number: optionalText(64).describe('Supplier VAT number as printed.'),
    customer_name: optionalText(200).describe('Customer name as printed.'),
    matched_company_id: optUuid.describe('CRM company the document is matched to.'),
    suggested_category_id: optUuid.describe('Category to use for the record.'),
    invoice_number: optionalText(120).describe('Invoice number as printed.'),
    invoice_date: dateStr.nullable().optional().describe('Invoice date (YYYY-MM-DD). Required to approve.'),
    due_date: dateStr.nullable().optional().describe('Due date (YYYY-MM-DD).'),
    description: optionalText(500).describe('Description of the record to create.'),
    currency: currency.nullable().optional().describe('Currency of the amounts.'),
    net_amount: money.nullable().optional().describe('Net amount.'),
    vat_percent: percent.nullable().optional().describe('VAT percentage.'),
    vat_amount: money.nullable().optional().describe('VAT amount.'),
    gross_amount: money.nullable().optional().describe('Gross amount. Net plus VAT must equal it to approve.'),
    payment_info: PaymentInfoSchema.nullable().optional().describe('Payment details printed on the document.'),
    review_notes: optionalText(2000).describe('Reviewer notes.'),
    lines: z.array(ImportLineSchema).max(200).optional().describe('Invoice lines (up to 200). Replaces all extracted lines.'),
});
export type UpdateImportDto = z.infer<typeof UpdateImportSchema>;
/**
 * Approve = create the ledger record from the (edited) values. Extracted fields may be overridden in the same call;
 * record-only fields (category, project, payment) are chosen here.
 */
export const ApproveImportSchema = UpdateImportSchema.extend({
    category_id: optUuid.describe('Category of the record. Default: the suggested category.'),
    subcategory_id: optUuid.describe('Subcategory of the record.'),
    project_id: optUuid.describe('Project of the record.'),
    branch_id: optUuid.describe('Branch of the record.'),
    payment_method_id: optUuid.describe('Payment method of the record.'),
    vat_treatment: z.nativeEnum(LedgerVatTreatment).optional().describe('VAT treatment of the record.'),
    attachment_kind: z.nativeEnum(LedgerAttachmentKind).optional().describe('Kind of attachment the original file becomes. Default: `INVOICE`, or `RECEIPT` for an expense without an invoice number.'),
    /** DRAFT keeps the record out of reports; POSTED (default) posts it or sends it to review under the approval policy. */
    status: z.enum(['DRAFT', 'POSTED']).optional().describe('`POSTED` (default) posts the record or sends it to review under the approval policy. `DRAFT` keeps it out of reports.'),
    /** Record the full gross amount as paid on the invoice date. */
    mark_paid: z.boolean().optional().describe('Record the full gross amount as paid on the invoice date.'),
    /** Remember the supplier mapping (alias + default category) on its ledger supplier profile. */
    remember_supplier: z.boolean().optional().describe('Save the supplier name alias and category on the supplier profile. Default: `true`.'),
    /** Create the record even though a record with the same supplier, invoice number and gross exists. */
    allow_duplicate: z.boolean().optional().describe('Create the record even though one with the same supplier, invoice number and gross amount exists.'),
});
export type ApproveImportDto = z.infer<typeof ApproveImportSchema>;
export const RejectImportSchema = z.object({ review_notes: z.string().trim().min(1).max(2000).describe('Why the import is rejected.') });
export const MarkDuplicateSchema = z.object({ duplicate_of_record_id: optUuid.describe('Ledger record this import duplicates.'), duplicate_of_import_id: optUuid.describe('Other import this import duplicates.'), review_notes: optionalText(2000).describe('Optional note.') });
export type MarkDuplicateDto = z.infer<typeof MarkDuplicateSchema>;
export const PayClaimSchema = z.object({ payment_method_id: optUuid.describe('Payment method (bank account, cash box) the reimbursement was paid from.'), paid_on: dateStr.optional().meta({ description: 'Payment date (YYYY-MM-DD). Default: today.', example: '2026-12-31' }), reference: optionalText(200).describe('Payment reference. Default: the claim number.') });

// --- Budgets ---------------------------------------------------------------------------------------
export const BudgetLineSchema = z.object({
    category_id: optUuid.describe('Expense category (for `CATEGORY` budgets).'),
    project_id: optUuid.describe('Project (for `PROJECT` budgets).'),
    department_id: optUuid.describe('Department (for `DEPARTMENT` budgets).'),
    month: z.number().int().min(1).max(12).describe('Fiscal month, 1 to 12 (1 = first month of the fiscal year).'),
    planned_amount: moneyPos.meta({ description: 'Planned net spend for the month.', example: '2000.00' }),
});
export const CreateBudgetSchema = z.object({
    name: z.string().trim().min(1).max(160).describe('Budget name, unique per fiscal year.'),
    fiscal_year: z.number().int().min(2000).max(2100).meta({ description: 'Fiscal year of the budget.', example: 2027 }),
    scope: z.nativeEnum(LedgerBudgetScope).optional().describe('What the lines plan: categories, projects or departments.'),
    basis: z.nativeEnum(LedgerReportBasis).optional().describe('Stored with the budget. Actuals always use posted expense net amounts by transaction date.'),
    currency: currency.optional().describe('Currency. Default: the reporting currency.'),
    status: z.nativeEnum(LedgerBudgetStatus).optional().describe('Budget status.'),
    warn_percent: z.number().int().min(1).max(200).optional().describe('Usage percentage at which a subject is flagged.'),
    notes: optionalText(2000).describe('Internal notes.'),
    lines: z.array(BudgetLineSchema).max(2000).optional().describe('Planned amounts (up to 2000). On update they replace all lines.'),
});
export const UpdateBudgetSchema = CreateBudgetSchema.partial();
export type CreateBudgetDto = z.infer<typeof CreateBudgetSchema>;
export type UpdateBudgetDto = z.infer<typeof UpdateBudgetSchema>;
export const BudgetQuerySchema = z.object({ year: z.coerce.number().int().optional().describe('Only budgets of this fiscal year.'), status: z.nativeEnum(LedgerBudgetStatus).optional().describe('Only budgets with this status.') });

// --- Periods -----------------------------------------------------------------------------------------
export const CreatePeriodSchema = z.object({
    type: z.nativeEnum(FinancialPeriodType).describe('Period type.'),
    name: z.string().trim().min(1).max(120).describe('Period name, e.g. "Q1 2027".'),
    fiscal_year: z.number().int().nullable().optional().describe('Fiscal year. Default: the year of `start_date`.'),
    start_date: dateStr.meta({ description: 'First day (YYYY-MM-DD).', example: '2027-01-01' }),
    end_date: dateStr.meta({ description: 'Last day (YYYY-MM-DD).', example: '2027-03-31' }),
    notes: optionalText(1000).describe('Internal notes.'),
});
export const GeneratePeriodsSchema = z.object({ fiscal_year: z.number().int().min(2000).max(2100).meta({ description: 'Fiscal year to generate (the year it starts in).', example: 2027 }), type: z.enum(['MONTH', 'QUARTER', 'YEAR']).optional().describe('Period length. Default: `MONTH`.') });
export const PeriodQuerySchema = z.object({ year: z.coerce.number().int().optional().describe('Only periods of this fiscal year.'), type: z.nativeEnum(FinancialPeriodType).optional().describe('Only periods of this type.'), status: z.nativeEnum(FinancialPeriodStatus).optional().describe('Only periods with this status.') });

// --- Reports -------------------------------------------------------------------------------------------
export const ReportRangeSchema = z.object({
    from: dateStr.optional().meta({ description: 'Start of the range (YYYY-MM-DD). Default: 1 January of the current year.', example: '2026-01-01' }),
    to: dateStr.optional().meta({ description: 'End of the range, inclusive (YYYY-MM-DD). Default: today.', example: '2026-12-31' }),
    basis: z.nativeEnum(LedgerReportBasis).optional().describe('`ACCRUAL` (default): by transaction date. `CASH`: by settlement date.'),
    branch_id: z.string().uuid().optional().describe('Only records of this branch.'),
    project_id: z.string().uuid().optional().describe('Only records of this project.'),
    company_id: z.string().uuid().optional().describe('Only records of this CRM company.'),
    category_id: z.string().uuid().optional().describe('Only records in this category.'),
    department_id: z.string().uuid().optional().describe('Only records of this department.'),
    group_by: z.enum(['rate', 'category', 'counterparty', 'month']).optional().describe('VAT report only: group by `rate` (default), `category`, `counterparty` or `month`.'),
    compare: z.enum(['previous_period', 'previous_year']).optional().describe('Profit and loss only: add a comparison with the previous period or the same range last year.'),
    format: z.enum(['json', 'csv']).optional().describe('Not used by these endpoints.'),
});
export type ReportRange = z.infer<typeof ReportRangeSchema>;
export const ProfitabilityQuerySchema = ReportRangeSchema.extend({ scope: z.enum(['PROJECT', 'CUSTOMER']).optional().describe('Group by project or by customer. Default: `PROJECT`.') });
export type ProfitabilityQuery = z.infer<typeof ProfitabilityQuerySchema>;

// --- Insights -------------------------------------------------------------------------------------------
export const InsightQuerySchema = BaseListQuerySchema.extend({ status: z.nativeEnum(LedgerInsightStatus).optional().describe('Only insights with this status. Default: `OPEN`.'), kind: z.nativeEnum(LedgerInsightKind).optional().describe('Only insights of this kind.') });
export type InsightQuery = z.infer<typeof InsightQuerySchema>;

export const IdSchema = z.object({ id: uuid.describe('ID (UUID).') });

export const CreateVatReturnSchema = z.object({
    period_id: z.string().uuid().describe('Closed or locked financial period to prepare the return for.'),
    basis: z.nativeEnum(LedgerReportBasis).optional().describe('Reporting basis of the return. Default: `ACCRUAL`.'),
});
export type CreateVatReturnDto = z.infer<typeof CreateVatReturnSchema>;
export const VatReturnActionBodySchema = z.object({
    authority_reference: z.string().max(120).nullable().optional().describe('Only for `file`: reference or receipt number given by the tax authority.'),
    document_id: z.string().uuid().nullable().optional().describe('Only for `file`: ID of the filing confirmation stored in Files.'),
    notes: z.string().max(2000).nullable().optional().describe('Only for `file`: notes about the filing. Default: the existing notes.'),
});
export type VatReturnActionDto = z.infer<typeof VatReturnActionBodySchema>;

// Path parameters
export const AgingTypeSchema = z.preprocess((v) => (typeof v === 'string' ? v.toLowerCase() : v), z.enum(['income', 'expense']));
export type AgingType = z.infer<typeof AgingTypeSchema>;
export const RecurringActionSchema = z.enum(['pause', 'resume', 'end', 'generate-now']);
export type RecurringAction = z.infer<typeof RecurringActionSchema>;
export const PeriodActionSchema = z.enum(['close', 'reopen', 'lock']);
export type PeriodAction = z.infer<typeof PeriodActionSchema>;
export const VatReturnActionSchema = z.enum(['file', 'paid']);
export type VatReturnAction = z.infer<typeof VatReturnActionSchema>;
export const InsightActionSchema = z.enum(['accept', 'dismiss']);
export type InsightAction = z.infer<typeof InsightActionSchema>;
