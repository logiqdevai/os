import type { QueryKey } from "@tanstack/react-query";


export interface TagRef {
    id: string;
    name: string;
    color: string | null;
}

export interface CompanyRef {
    id: string;
    name: string;
    website: string | null;
    type: string;
}

export interface ContactRef {
    id: string;
    first_name: string;
    last_name: string | null;
    email: string | null;
    job_title?: string | null;
    company_id?: string | null;
}

/** Decimal columns arrive as strings; money is null without crm.financials.read. */
export type Money = string | number | null;

/** 409 body when a create finds possible duplicates (02 §22). */
export interface DuplicateConflict<T = { id: string; match: string; name?: string }> {
    code: "possible_duplicates";
    message: string;
    duplicates: T[];
}

export const contactName = (c: { first_name: string; last_name?: string | null } | null | undefined) => (c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : "");

export const RecordEntityTypes = {
    CRM_COMPANY: "CRM_COMPANY",
    CRM_CONTACT: "CRM_CONTACT",
    CRM_LEAD: "CRM_LEAD",
    CRM_DEAL: "CRM_DEAL",
    CRM_ACTIVITY: "CRM_ACTIVITY",
} as const;
export type CrmEntityType = (typeof RecordEntityTypes)[keyof typeof RecordEntityTypes];
/** Record types that carry platform tags (02 §28): the CRM records plus projects. */
export type TaggableEntityType = Exclude<CrmEntityType, "CRM_ACTIVITY"> | "PROJECT";

/**
 * What a CRM write refreshes when it settles:
 *   - `"records"` (default): every CRM record query;
 *   - `"linked"`: records + the other modules that show companies / contacts / deals;
 *   - a list of keys: exactly those (setup writes pass their own key, plus records when records embed the setup row).
 */
export type CrmScope = "records" | "linked" | QueryKey[];
