import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

export type ToolKind = "all" | "read" | "write" | "usable";

export const ToolKindOptions: { value: ToolKind; label: string }[] = [
    { value: "all", label: "All actions" },
    { value: "read", label: "Read only" },
    { value: "write", label: "Changes data" },
    { value: "usable", label: "I can use" },
];

/** Record types that can show a "Run workflow" button (MANUAL trigger with `entity_type`). */
export const RecordButtonOptions = [
    { id: "CRM_DEAL", label: "Deals" },
    { id: "CRM_COMPANY", label: "Companies" },
    { id: "CRM_CONTACT", label: "Contacts" },
    { id: "CRM_LEAD", label: "Leads" },
    { id: "TICKET", label: "Support tickets" },
    { id: "PROJECT", label: "Projects" },
    { id: "TASK", label: "Tasks" },
];

/** Block categories of the builder palette, in the order the groups are shown. */
export const BlockCategoryOptions: DropdownOption[] = [
    { id: "logic", label: "Logic" },
    { id: "flow", label: "Flow control" },
    { id: "data", label: "Data" },
    { id: "ai", label: "AI" },
    { id: "people", label: "People" },
    { id: "communication", label: "Communication" },
    { id: "module", label: "App actions" },
];

/** Output ports of a block on the canvas (`out`, the only port of most blocks, has no label). */
export const BlockPortOptions: DropdownOption[] = [
    { id: "out", label: "" },
    { id: "true", label: "Yes" },
    { id: "false", label: "No" },
    { id: "default", label: "Otherwise" },
    { id: "each", label: "Each item" },
    { id: "done", label: "Done" },
    { id: "approved", label: "Approved" },
    { id: "rejected", label: "Rejected" },
    { id: "timeout", label: "Timed out" },
    { id: "low_confidence", label: "Unsure" },
    { id: "error", label: "On error" },
];
