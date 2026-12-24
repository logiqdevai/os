import { useMemo } from "react";
import { Flag } from "@/components/ui/flag";
import { SearchableSelect, type SearchableGroup, type SearchableOption } from "@/components/ui/searchable-select";
import { CommonCountryCodes } from "@/config/constants/dropdowns/shared/locale-codes.options";
import { allCountryCodes, countryFlag, countryName } from "@/lib/locale-codes.utils";

const toOption = (code: string): SearchableOption => ({ value: code, label: countryName(code), keywords: code });

let cached: SearchableGroup[] | undefined;
function buildGroups(): SearchableGroup[] {
    cached ??= [
        { heading: "Most used", options: CommonCountryCodes.map(toOption) },
        { heading: "All countries", options: allCountryCodes().filter((c) => !CommonCountryCodes.includes(c)).map(toOption) },
    ];
    return cached;
}

/**
 * Shared country selector (ISO 3166-1 alpha-2, upper case): searchable by name and code, most-used countries first, with flags.
 * `emptyLabel` adds a leading "no value" option (e.g. "Not set") that maps to `emptyValue`. `exclude` hides codes (e.g. ones already in a list).
 */
export function CountrySelect({
    value, onChange, emptyLabel, emptyValue = "", exclude, placeholder = "Select country", disabled, className, id, "aria-label": ariaLabel = "Country",
}: {
    value: string | null | undefined; onChange: (code: string) => void; emptyLabel?: string; emptyValue?: string; exclude?: string[]; placeholder?: string;
    disabled?: boolean; className?: string; id?: string; "aria-label"?: string;
}) {
    const excludeKey = exclude?.join(",") ?? "";
    const groups = useMemo(() => {
        const skip = new Set(excludeKey ? excludeKey.split(",") : []);
        const base = skip.size ? buildGroups().map((g) => ({ ...g, options: g.options.filter((o) => !skip.has(o.value)) })) : buildGroups();
        return emptyLabel ? [{ heading: "", options: [{ value: emptyValue, label: emptyLabel }] }, ...base] : base;
    }, [emptyLabel, emptyValue, excludeKey]);
    return (
        <SearchableSelect
            id={id} aria-label={ariaLabel} className={className} disabled={disabled} value={value ? (value === emptyValue ? value : value.toUpperCase()) : emptyValue} onChange={onChange} groups={groups}
            placeholder={placeholder} searchPlaceholder="Search countries..." emptyText="No country found"
            renderValue={(v) => (v ? countryName(v) : undefined)}
            renderIcon={(v) => (v && v !== emptyValue ? <Flag code={countryFlag(v)} /> : null)}
        />
    );
}
