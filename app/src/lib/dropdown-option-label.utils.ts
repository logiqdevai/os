import { humanizeKey } from "@/lib/humanize";

export interface DropdownOption<T extends string = string> {
    id: T;
    label: string;
}

/**
 * Display label for an enum value from a `config/constants/dropdowns/**` options array. A value missing from the
 * catalog is shown in readable form ("ON_HOLD" → "On hold") rather than as the raw key.
 */
export function getDropdownOptionLabel<T extends string>(options: readonly DropdownOption<T>[], id: T | string | null | undefined): string {
    if (id === null || id === undefined) return "—";
    return options.find((o) => o.id === id)?.label ?? humanizeKey(String(id));
}
