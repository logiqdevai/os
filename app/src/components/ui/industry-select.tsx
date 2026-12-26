import { SearchableSelect } from "@/components/ui/searchable-select";
import { IndustryOptions } from "@/config/constants/dropdowns/shared/industry.options";

const GROUPS = [{ heading: "", options: IndustryOptions.map((o) => ({ value: o.id, label: o.label })) }];

/**
 * Shared industry selector (searchable) over the shared industry list — use it wherever an industry is picked
 * (companies, leads, filters). Stores the code; show labels with `getDropdownOptionLabel(IndustryOptions, code)`.
 * `clearable` adds a "Not set" option (maps to "") once a value is picked.
 */
export function IndustrySelect({
    value, onChange, clearable = true, placeholder = "Select industry", disabled, className, id, "aria-label": ariaLabel = "Industry",
}: {
    value: string | null | undefined; onChange: (code: string) => void; clearable?: boolean; placeholder?: string; disabled?: boolean; className?: string; id?: string; "aria-label"?: string;
}) {
    const groups = clearable && value ? [{ heading: "", options: [{ value: "", label: "Not set" }, ...GROUPS[0].options] }] : GROUPS;
    return (
        <SearchableSelect
            id={id} aria-label={ariaLabel} className={className} disabled={disabled} value={value ?? ""} onChange={onChange} groups={groups}
            placeholder={placeholder} searchPlaceholder="Search industries..." emptyText="No industry found"
        />
    );
}
