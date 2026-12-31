/** 01 §149 — what can be copied into a new organization (api: organization-copy.categories.ts). */
export type CopyCategoryKey = "settings" | "structure" | "roles" | "members" | "crm" | "projects" | "templates" | "docs" | "automation";

export type OrganizationCopyStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";

export interface CopyCategorySummary {
    category: CopyCategoryKey;
    label: string;
    records: number;
    items: { label: string; count: number }[];
}

export interface OrganizationCopyJob {
    id: string;
    source_organization_id: string;
    source_organization_name: string;
    categories: CopyCategoryKey[];
    status: OrganizationCopyStatus;
    result: CopyCategorySummary[] | null;
    error: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string;
}

/** GET /organizations — one of the signed-in user's organizations. */
export interface MyOrganization {
    id: string;
    display_name: string;
    legal_name: string;
    slug: string;
    status: string;
    logo_url: string | null;
    logo_dark_url: string | null;
    created_at: string;
    membership_id: string;
    job_title: string | null;
    roles: string[];
    active_members: number;
    is_default: boolean;
    can_delete: boolean;
    can_copy: boolean;
    copy_categories: CopyCategoryKey[];
    copy: OrganizationCopyJob | null;
}

export interface OrganizationRemoved {
    id: string;
    status: string;
    deleted_at: string;
    deletion_scheduled_at: string;
}
