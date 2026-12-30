import type { ModuleKey } from "@/config/apps/app.types";

/** Apps that have a trash (api/src/shared/trash/trash.constants.ts → TRASH_APPS). */
export type TrashModule = Extract<
    ModuleKey,
    "CRM" | "PROPOSALS" | "CONTRACTS" | "PROJECTS" | "TASKS" | "FINANCE" | "INCOME_EXPENSE" | "EMPLOYEES" | "COMMUNICATION" | "SUPPORT" | "BUSINESS_DOCS" | "DOCUMENTS" | "TIME_TRACKING" | "CALENDAR" | "AUTOMATION" | "BOARDS"
>;

export interface TrashItem {
    /** Record type id, e.g. `crm_contact`. */
    type: string;
    /** Singular label of the type, e.g. "Contact". */
    label: string;
    id: string;
    title: string;
    subtitle: string | null;
    deleted_at: string;
    deleted_by: { id: string; name: string } | null;
    /** When the daily job deletes it for good; null = kept until someone empties the trash. */
    purge_at: string | null;
    /** Route of the record once restored. */
    route: string | null;
}

export interface TrashTypeCount {
    type: string;
    label: string;
    plural: string;
    count: number;
}

export interface TrashListResponse {
    data: TrashItem[];
    pagination: { total: number; page: number; limit: number; total_pages: number; has_next: boolean; has_prev: boolean };
    types: TrashTypeCount[];
    /** Days a trashed record stays restorable in this app; null = until emptied by hand. */
    retention_days: number | null;
    can_manage: boolean;
    legal_hold: boolean;
}

export interface TrashListParams {
    module: TrashModule;
    type?: string;
    search?: string;
    page?: number;
    limit?: number;
}

export interface AppTrashSettings {
    module: TrashModule;
    label: string;
    /** true = follows the organization default. */
    inherit: boolean;
    /** The app's own period when not inheriting (null = until emptied). */
    retention_days: number | null;
    /** What the app uses now. */
    effective_days: number | null;
    can_manage: boolean;
}

export interface TrashSettings {
    default_days: number | null;
    can_manage_default: boolean;
    legal_hold: boolean;
    apps: AppTrashSettings[];
}

export interface UpdateAppTrashSettingsDto {
    module: TrashModule;
    inherit: boolean;
    retention_days?: number | null;
}

export interface EmptyTrashResult {
    purged: number;
    failed: { type: string; id: string; reason: string }[];
}
