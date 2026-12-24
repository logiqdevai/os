import { useMemo } from "react";
import { Flag } from "@/components/ui/flag";
import { SearchableSelect, type SearchableGroup, type SearchableOption } from "@/components/ui/searchable-select";
import { CommonLanguageCodes, CommonLocaleCodes, LanguageCodes, LocaleCodes } from "@/config/constants/dropdowns/shared/locale-codes.options";
import { languageFlag, languageName } from "@/lib/locale-codes.utils";

const toOption = (tag: string): SearchableOption => ({ value: tag, label: languageName(tag), keywords: tag });
const byName = (a: string, b: string) => languageName(a).localeCompare(languageName(b));

const cached: Partial<Record<"language" | "locale", SearchableGroup[]>> = {};
function buildGroups(mode: "language" | "locale"): SearchableGroup[] {
    if (cached[mode]) return cached[mode];
    const languages = [...LanguageCodes].filter((c) => !CommonLanguageCodes.includes(c)).sort(byName);
    cached[mode] = mode === "language"
        ? [
            { heading: "Most used", options: CommonLanguageCodes.map(toOption) },
            { heading: "All languages", options: languages.map(toOption) },
        ]
        : [
            { heading: "Most used", options: CommonLocaleCodes.map(toOption) },
            { heading: "Regional formats", options: LocaleCodes.filter((c) => !CommonLocaleCodes.includes(c)).sort(byName).map(toOption) },
            { heading: "Languages", options: [...CommonLanguageCodes, ...languages].map(toOption) },
        ];
    return cached[mode];
}

/**
 * Shared language selector (BCP 47): searchable by name and tag, most-used first, with a representative flag.
 * `regional` also offers language + region locales ("en-GB", "el-GR") for number and date formatting; without it the value is a plain language ("el").
 * `emptyLabel` adds a leading "no value" option (e.g. "Every language") that maps to `emptyValue`.
 */
export function LanguageSelect({
    value, onChange, regional, emptyLabel, emptyValue = "", placeholder, disabled, className, id, "aria-label": ariaLabel = regional ? "Locale" : "Language",
}: {
    value: string | null | undefined; onChange: (tag: string) => void; regional?: boolean; emptyLabel?: string; emptyValue?: string; placeholder?: string;
    disabled?: boolean; className?: string; id?: string; "aria-label"?: string;
}) {
    const groups = useMemo(() => {
        const base = buildGroups(regional ? "locale" : "language");
        return emptyLabel ? [{ heading: "", options: [{ value: emptyValue, label: emptyLabel }] }, ...base] : base;
    }, [regional, emptyLabel, emptyValue]);
    return (
        <SearchableSelect
            id={id} aria-label={ariaLabel} className={className} disabled={disabled} value={value ?? emptyValue} onChange={onChange} groups={groups}
            placeholder={placeholder ?? (regional ? "Select locale" : "Select language")} searchPlaceholder={regional ? "Search locales..." : "Search languages..."} emptyText="No language found"
            renderValue={(v) => (v ? languageName(v) : undefined)}
            renderIcon={(v) => (v && v !== emptyValue ? <Flag code={languageFlag(v)} /> : null)}
        />
    );
}
