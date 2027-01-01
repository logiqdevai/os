import { z } from 'zod';

/** AI categorization of expense records. */
export const AiCategorySchema = z.object({
    items: z.array(z.object({
        record_id: z.string().describe('Id of the expense record, exactly as given.'),
        category_id: z.string().nullable().describe('Id of the best matching category from the list (a subcategory when one fits), or null when none fits.'),
        confidence: z.number().describe('How sure you are, 0 to 100.'),
        reason: z.string().describe('One short sentence explaining the choice.'),
    })),
});

export type AiCategories = z.infer<typeof AiCategorySchema>;

const nullableNum = z.number().nullable();
const nullableText = z.string().nullable();

/** Values read from a supplier invoice or receipt. Every value is nullable: the model leaves out what the document does not show. */
export const ExtractionSchema = z.object({
    document_kind: z.enum(['invoice', 'receipt', 'credit_note', 'other']).describe('What the document is.'),
    supplier_name: nullableText.describe('Seller / issuer of the document.'),
    supplier_vat_number: nullableText.describe('Seller VAT or tax id exactly as printed, including the country prefix.'),
    customer_name: nullableText.describe('Buyer named on the document, if any.'),
    invoice_number: nullableText.describe('Invoice or receipt number.'),
    invoice_date: nullableText.describe('Issue date, YYYY-MM-DD.'),
    due_date: nullableText.describe('Payment due date, YYYY-MM-DD; compute it from the payment terms when only terms are printed.'),
    description: nullableText.describe('Short description of what was bought (max 120 characters), e.g. "Cloud hosting October 2026".'),
    currency: nullableText.describe('ISO 4217 code, e.g. EUR.'),
    net_amount: nullableNum.describe('Total before VAT.'),
    vat_percent: nullableNum.describe('VAT rate in percent when one rate applies to the whole document (0 for reverse charge or exempt).'),
    vat_amount: nullableNum.describe('Total VAT.'),
    gross_amount: nullableNum.describe('Total payable including VAT.'),
    payment_info: z.object({
        iban: nullableText, bank: nullableText, reference: nullableText, terms: nullableText, method: nullableText.describe('e.g. bank transfer, card, cash, direct debit'),
    }).nullable(),
    lines: z.array(z.object({
        description: z.string(),
        quantity: nullableNum,
        unit_price: nullableNum,
        net_amount: nullableNum,
        vat_percent: nullableNum,
        vat_amount: nullableNum,
        gross_amount: nullableNum,
        confidence: nullableNum.describe('0-100'),
    })).describe('Line items as printed (empty when the document has none).'),
    suggested_category_id: nullableText.describe('id of the best matching expense category from the list, or null.'),
    confidence: z.number().describe('Overall confidence 0-100 that the values are read correctly.'),
    field_confidence: z.object({
        supplier_name: nullableNum, invoice_number: nullableNum, invoice_date: nullableNum, due_date: nullableNum, currency: nullableNum,
        net_amount: nullableNum, vat_amount: nullableNum, gross_amount: nullableNum,
    }).describe('Confidence 0-100 per field (null when the field is empty).'),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
