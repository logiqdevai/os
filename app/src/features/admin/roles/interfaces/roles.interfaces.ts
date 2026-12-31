import type { ModuleKey } from "@/config/apps/app.types";
import type { ScopeType } from "@/config/constants/dropdowns/admin/scope-type-form.options";
import type { AvatarPerson } from "@/components/ui/member-avatar";

export type RoleType = "SYSTEM" | "ORGANIZATION" | "BRANCH" | "TEAM" | "PROJECT" | "CUSTOMER_PORTAL";
export type RoleStatus = "DRAFT" | "PUBLISHED" | "DEPRECATED";
export type PermissionEffect = "ALLOW" | "DENY";

export interface Role {
    id: string;
    organization_id: string | null;
    name: string;
    slug: string;
    description: string | null;
    type: RoleType;
    status: RoleStatus;
    is_system: boolean;
    template_role_id: string | null;
    default_scope: ScopeType;
    modules: ModuleKey[];
    version: number;
    published_at: string | null;
    created_at: string;
    updated_at: string;
    is_template: boolean;
    /** A system role whose permissions this organization changed. */
    is_customized?: boolean;
    _count?: { permissions: number; assignments: number };
}

export interface RolePermissionRow {
    role_id: string;
    permission_id: string;
    effect: PermissionEffect;
    permission: { key: string; module: ModuleKey; resource: string; action: string; is_sensitive: boolean; description: string | null };
}

export interface RoleDetail extends Omit<Role, "_count"> {
    permissions: RolePermissionRow[];
    versions: { id: string; version: number; note: string | null; published_at: string; published_by: { id: string; user: { display_name: string | null; email: string } } | null }[];
    template: { id: string; name: string } | null;
    /** False only for the Owner role (always every permission). System roles are editable: permissions only, per organization. */
    is_editable: boolean;
    /** A system role whose permissions this organization changed (01 §111 RoleTemplateOverride). */
    is_customized: boolean;
    customized_at: string | null;
    _count: { assignments: number; permissions?: number };
}

/** A published snapshot of a role (01 §112 RoleVersion). */
export interface RoleVersionDetail {
    id: string;
    role_id: string;
    version: number;
    name: string;
    description: string | null;
    default_scope: ScopeType;
    modules: ModuleKey[];
    permissions: { permission_key: string; effect: PermissionEffect }[];
    note: string | null;
    published_at: string;
    published_by: { id: string; user: { display_name: string | null; email: string } } | null;
}

export interface RolePermissionInput {
    key: string;
    effect?: PermissionEffect;
}

export interface CreateRoleDto {
    name: string;
    description?: string;
    type?: RoleType;
    default_scope?: ScopeType;
    modules?: ModuleKey[];
    template_role_id?: string;
    permissions?: RolePermissionInput[];
}
export type UpdateRoleDto = Partial<Omit<CreateRoleDto, "template_role_id">>;

/** GET /roles/:id/usage — who holds a custom role before it is deleted. */
export interface RoleUsageAssignment {
    id: string;
    scope_type: ScopeType;
    scope_id: string | null;
    scope_label: string | null;
    valid_until: string | null;
    from_sso: boolean;
    membership: { id: string; status: string; user: AvatarPerson & { email?: string | null } } | null;
    service_account: { id: string; name: string } | null;
}

export interface RoleUsage {
    role: { id: string; name: string; type: RoleType; status: RoleStatus };
    assignments: RoleUsageAssignment[];
    pending_invitations: number;
    sso_group_mappings: number;
    customer_portal_members: number;
}

/** DELETE /roles/:id — a decision for every holder: a replacement role, or null to remove it. */
export interface DeleteRoleDto {
    assignments: { assignment_id: string; role_id: string | null }[];
    invitation_role_id?: string | null;
}

export interface DeleteRoleResult { success: true; moved: number; removed: number; invitations_moved: number; invitations_cancelled: number }
