import { useMemo } from "react";
import { Flag } from "@/components/ui/flag";
import { SearchableSelect, type SearchableGroup, type SearchableOption } from "@/components/ui/searchable-select";
import { CommonCurrencyCodes } from "@/config/constants/dropdowns/shared/locale-codes.options";
import { currencyFlag, currencyName } from "@/lib/locale-codes.utils";

const toOption = (code: string): SearchableOption => ({ value: code, label: `${code} · ${currencyName(code)}` });

let cached: SearchableGroup[] | undefined;
function buildGroups(): SearchableGroup[] {
    if (cached) return cached;
    let all: string[] = [];
    try { all = Intl.supportedValuesOf("currency"); } catch { /* old browser: common only */ }
    cached = [
        { heading: "Most used", options: CommonCurrencyCodes.map(toOption) },
        { heading: "All currencies", options: all.filter((c) => !CommonCurrencyCodes.includes(c)).map(toOption) },
    ];
    return cached;
}

/**
 * Shared currency selector (ISO 4217, upper case): searchable by code and name, most-used currencies first, with a representative flag.
 * `emptyLabel` adds a leading "no value" option (e.g. "Organization default") that maps to `emptyValue`.
 */
export function CurrencySelect({
    value, onChange, emptyLabel, emptyValue = "", placeholder = "Select currency", disabled, className, id, "aria-label": ariaLabel = "Currency",
}: { value: string | null | undefined; onChange: (code: string) => void; emptyLabel?: string; emptyValue?: string; placeholder?: string; disabled?: boolean; className?: string; id?: string; "aria-label"?: string }) {
    const groups = useMemo(() => {
        const base = buildGroups();
        return emptyLabel ? [{ heading: "", options: [{ value: emptyValue, label: emptyLabel }] }, ...base] : base;
    }, [emptyLabel, emptyValue]);
    return (
        <SearchableSelect
            id={id} aria-label={ariaLabel} className={className} disabled={disabled} value={value ?? emptyValue} onChange={onChange} groups={groups}
            placeholder={placeholder} searchPlaceholder="Search currencies..." emptyText="No currency found"
            renderValue={(v) => (v ? toOption(v.toUpperCase()).label : undefined)}
            renderIcon={(v) => (v && v !== emptyValue ? <Flag code={currencyFlag(v)} /> : null)}
        />
    );
}
