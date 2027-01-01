import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Active / Archived toggle on admin lists (`archived` query param; "all" = not filtered = active rows only). */
export const ArchivedStateOptions: DropdownOption<"all" | "true">[] = [
    { id: "all", label: "Active" },
    { id: "true", label: "Archived" },
];

/** Archived toggle on lists. */
export const ArchivedFilterOptions: DropdownOption<"active" | "archived">[] = [
    { id: "active", label: "Active" },
    { id: "archived", label: "Archived" },
];
