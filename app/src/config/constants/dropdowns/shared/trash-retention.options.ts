import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** Trash periods in days; "never" = keep until someone empties the trash (api: retention_days null). */
export const TrashRetentionPeriodOptions: DropdownOption<string>[] = [
    { id: "7", label: "7 days" },
    { id: "14", label: "14 days" },
    { id: "30", label: "30 days" },
    { id: "60", label: "60 days" },
    { id: "90", label: "90 days" },
    { id: "180", label: "6 months" },
    { id: "365", label: "1 year" },
    { id: "never", label: "Until emptied by hand" },
];

/** App-level choice: follow the organization default, or one of the periods above. */
export const TRASH_RETENTION_INHERIT = "inherit";

/** "30 days" / "6 months" / "until emptied by hand" for a stored value. */
export function getTrashRetentionLabel(days: number | null): string {
    if (days === null) return "until emptied by hand";
    const known = TrashRetentionPeriodOptions.find((o) => o.id === String(days));
    return known ? known.label : `${days} days`;
}

/** Period options plus the stored value when it is not one of the presets (set through the API). */
export function trashRetentionOptions(current: number | null): DropdownOption<string>[] {
    if (current === null || TrashRetentionPeriodOptions.some((o) => o.id === String(current))) return TrashRetentionPeriodOptions;
    return [...TrashRetentionPeriodOptions.slice(0, -1), { id: String(current), label: `${current} days` }, TrashRetentionPeriodOptions[TrashRetentionPeriodOptions.length - 1]];
}
