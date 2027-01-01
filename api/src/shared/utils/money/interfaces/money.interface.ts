import { Prisma, TaxBehavior } from 'generated/prisma';

/**
 * Decimal-safe money helpers for 08 Billing and 09 Ledger. Never use JS floats for amounts:
 * every calculation goes through Prisma.Decimal (decimal.js) and is rounded half-up to 2 places.
 */
export type DecimalLike = Prisma.Decimal | number | string | null | undefined;

export interface VatInput {
    net_amount?: DecimalLike;
    gross_amount?: DecimalLike;
    vat_percent?: DecimalLike;
    pricing_mode?: TaxBehavior;
}

export interface LineInput {
    quantity: DecimalLike;
    unit_amount: DecimalLike;
    discount_amount?: DecimalLike;
    adjustment_amount?: DecimalLike;
    tax_percent?: DecimalLike;
    tax_behavior?: TaxBehavior;
}

export interface LineAmounts {
    net_amount: Prisma.Decimal;
    tax_amount: Prisma.Decimal;
    gross_amount: Prisma.Decimal;
}

export interface InvoiceDiscount {
    type: 'PERCENTAGE' | 'FIXED';
    value: DecimalLike;
}
