export interface LineInput {
    quantity: number;
    unit_price: number;
    discount_percent?: number | null;
    discount_amount?: number | null;
    tax_percent?: number | null;
    is_recurring?: boolean;
    billing_frequency?: string | null;
    is_optional?: boolean;
    selected_by_customer?: boolean | null;
}

export interface LineAmounts {
    discount_amount: number;
    net_amount: number;
    tax_amount: number;
    gross_amount: number;
}

export interface Totals {
    net_total: number;
    discount_total: number;
    tax_total: number;
    gross_total: number;
    recurring_monthly: number;
    recurring_annual: number;
    optional_total: number;
}
