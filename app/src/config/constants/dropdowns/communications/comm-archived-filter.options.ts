import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Active / Archived toggle on Campaigns lists (`archived` query param; "all" = not filtered = active rows only). */
export const CommArchivedFilterOptions: DropdownOption<"all" | "true">[] = [
    { id: "all", label: "Active" },
    { id: "true", label: "Archived" },
];
