import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

export const LastDaysOptions: DropdownOption<string>[] = [
    { id: "7", label: "Last 7 days" },
    { id: "30", label: "Last 30 days" },
    { id: "90", label: "Last 90 days" },
];
