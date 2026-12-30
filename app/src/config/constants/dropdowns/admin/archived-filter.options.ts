import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Active / Archived toggle on admin lists (`archived` query param; "all" = not filtered = active rows only). */
export const AdminArchivedFilterOptions: DropdownOption<"all" | "true">[] = [
    { id: "all", label: "Active" },
    { id: "true", label: "Archived" },
];
