import { useTaxRates } from "./use-billing";
import type { Product, TaxRate } from "../interfaces/billing.interfaces";
import { usePermissions } from "@/hooks/use-permission";

/**
 * Data of the shared line-item pickers (`components/billing/line-item-pickers`): who may read the tax rates and the
 * catalog (finance, deal pricing, proposal editing), the organization's rates, and what a catalog item fills in on a line.
 */

const TAX_RATE_READERS = ["finance.catalog.read", "finance.invoices.read", "finance.expenses.read", "finance.income.read", "crm.financials.read", "proposals.proposals.update"];
const CATALOG_READERS = ["finance.catalog.read", "crm.financials.read", "proposals.proposals.update"];
const NO_RATES: TaxRate[] = [];

/** The organization's active tax rates, when the person may read them (empty otherwise). */
export function useLineItemTaxRates() {
    const can = usePermissions().canAny(...TAX_RATE_READERS);
    const q = useTaxRates(undefined, can);
    const rates = q.data ?? NO_RATES;
    return { rates, defaultRate: rates.find((r) => r.is_default) ?? null, available: can && !q.isError };
}

/** Whether the person may pick items from the product / service catalog. */
export const useCanPickCatalog = () => usePermissions().canAny(...CATALOG_READERS);

/** What a catalog item fills in on a line: name, unit, the price in the document currency (or the first one) and the default tax. */
export interface CatalogLinePrefill {
    product_id: string;
    price_id: string | null;
    name: string;
    description: string | null;
    unit: string | null;
    unit_price: string | null;
    tax_rate_id: string | null;
    tax_percent: string | null;
    is_recurring: boolean;
}

export function catalogLinePrefill(p: Product, currency?: string | null): CatalogLinePrefill {
    const price = p.prices.find((x) => x.is_active && x.currency === currency) ?? p.prices.find((x) => x.is_active) ?? p.prices[0];
    return {
        product_id: p.id, price_id: price?.id ?? null, name: p.name, description: p.description, unit: p.unit,
        unit_price: price ? String(Number(price.unit_amount)) : null,
        tax_rate_id: p.default_tax_rate_id, tax_percent: p.default_tax_rate ? String(Number(p.default_tax_rate.percentage)) : null,
        is_recurring: price?.type === "RECURRING",
    };
}
