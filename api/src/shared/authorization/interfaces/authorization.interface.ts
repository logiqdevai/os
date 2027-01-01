import { ModuleKey, PermissionEffect } from 'generated/prisma';

/** One permission of a system role as edited by an organization (RoleTemplateOverride). */
export interface TemplateOverridePermission {
    effect: PermissionEffect;
    permission: { id: string; key: string; module: ModuleKey };
}

/** The scope ids of one record, to test whether a permission scope reaches it. */
export interface ScopedRecord {
    branch_id?: string | null;
    team_id?: string | null;
    project_id?: string | null;
    customer_id?: string | null;
    resource_id?: string | null;
}

/** Options of AuthorizationService.membersWithPermission. */
export interface PermissionHoldersOptions {
    /** Keep only members whose scope of the permission reaches this record (organization-wide holders always do). */
    record?: ScopedRecord;
    /** Only consider these membership ids (e.g. the holders of a role or the members of a team). */
    among?: string[];
    /** Membership ids to leave out (e.g. the requester under four-eyes rules). */
    exclude?: (string | null | undefined)[];
    /** At most this many ids (default 50). */
    limit?: number;
}
