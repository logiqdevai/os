import { useState } from "react";
import { EntityPicker } from "@/components/ui/entity-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProducts } from "@/features/billing/hooks/use-billing";
import { useCanPickCatalog, useLineItemTaxRates } from "@/features/billing/hooks/use-line-item-options";
import type { Product, TaxRate } from "@/features/billing/interfaces/billing.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatMoney } from "@/lib/format";

/**
 * Shared pickers of every line-item editor (invoices, deals, proposals, credit notes): the organization's tax rates
 * (/billing/tax) and its product / service catalog. Lay them out inside `LineItemCard` / `LineItemField`.
 *
 * @perm tax rates: finance.catalog.read | finance.invoices.read | finance.expenses.read | finance.income.read |
 *       crm.financials.read | proposals.proposals.update · catalog: finance.catalog.read | crm.financials.read | proposals.proposals.update
 * @api GET /finance/tax-rates · GET /finance/products
 * @mcp finance_tax_rates_read · finance_catalog_read
 */
const NONE = "__none";
const CUSTOM = "__custom";

const rateLabel = (r: Pick<TaxRate, "name" | "percentage">) => `${r.name} (${Number(r.percentage)}%)`;

interface TaxSelectBase { ariaLabel?: string; disabled?: boolean; className?: string }

/** Tax of a line that stores the rate itself (invoice lines: `tax_rate_id`). */
export function TaxRateSelect({ value, onChange, ariaLabel = "Tax", disabled, className }: TaxSelectBase & { value: string | null | undefined; onChange: (id: string | null) => void }) {
    const { rates } = useLineItemTaxRates();
    return (
        <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled}>
            <SelectTrigger aria-label={ariaLabel} className={className}><SelectValue /></SelectTrigger>
            <SelectContent>
                <SelectItem value={NONE}>No tax</SelectItem>
                {rates.map((r) => <SelectItem key={r.id} value={r.id}>{rateLabel(r)}</SelectItem>)}
            </SelectContent>
        </Select>
    );
}

/**
 * Tax of a line that stores a percentage (deal and proposal lines, credit note lines): the person picks one of the
 * organization's rates and the line keeps its percentage (billing maps it back to the rate when it invoices). A saved
 * percentage that matches no rate stays selectable. Without access to the rates it is a plain percentage field.
 */
export function TaxPercentSelect({ value, onChange, ariaLabel = "Tax", disabled, className }: TaxSelectBase & { value: string | null | undefined; onChange: (percent: string) => void }) {
    const { rates, available } = useLineItemTaxRates();
    const pct = value?.trim() ?? "";
    if (!available) return <Input inputMode="decimal" placeholder="0" aria-label={`${ariaLabel} %`} value={pct} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={className} />;
    const match = pct === "" ? null : rates.find((r) => Number(r.percentage) === Number(pct));
    const selected = pct === "" ? NONE : match?.id ?? CUSTOM;
    return (
        <Select value={selected} onValueChange={(v) => v !== CUSTOM && onChange(v === NONE ? "" : String(Number(rates.find((r) => r.id === v)?.percentage ?? 0)))} disabled={disabled}>
            <SelectTrigger aria-label={ariaLabel} className={className}><SelectValue /></SelectTrigger>
            <SelectContent>
                <SelectItem value={NONE}>No tax</SelectItem>
                {rates.map((r) => <SelectItem key={r.id} value={r.id}>{rateLabel(r)}</SelectItem>)}
                {selected === CUSTOM && <SelectItem value={CUSTOM}>{Number(pct)}% (not a tax rate)</SelectItem>}
            </SelectContent>
        </Select>
    );
}

/**
 * Pick a product or service from the catalog for a line (or "Custom line" to type it freely). `onPick` gets the
 * product so the editor can fill the line with `catalogLinePrefill`; null clears the link and keeps what was typed.
 */
export function CatalogItemPicker({ value, onPick, currency, ariaLabel = "Catalog item", disabled, className }: { value: string | null | undefined; onPick: (product: Product | null) => void; currency?: string | null; ariaLabel?: string; disabled?: boolean; className?: string }) {
    const [search, setSearch] = useState("");
    const products = useProducts({ limit: 50, active: true, search: useDebouncedValue(search) || undefined }, useCanPickCatalog());
    const list = products.data?.data ?? [];
    const items = list.map((p) => {
        const price = p.prices.find((x) => x.currency === currency) ?? p.prices[0];
        return { id: p.id, label: p.name, keywords: p.description ?? "", hint: price ? formatMoney(price.unit_amount, price.currency) : undefined };
    });
    return (
        <EntityPicker
            items={items} value={value} onSearch={setSearch} loading={products.isFetching} disabled={disabled} className={className}
            onChange={(id) => onPick(id ? list.find((p) => p.id === id) ?? null : null)}
            placeholder="Custom line" noneLabel="Custom line" ariaLabel={ariaLabel} searchPlaceholder="Search products and services…"
            emptyText={products.isError ? "The catalog is not available to you" : "No products or services. Add them under Billing → Products & prices."}
        />
    );
}
