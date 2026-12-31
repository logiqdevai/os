import type { Role } from "@/features/admin/roles/interfaces/roles.interfaces";

/** How the Roles screen groups roles. System roles are placed by slug; a custom role sits under "Custom roles". */
export interface RoleGroup {
    id: string;
    label: string;
    description: string;
}

export const ROLE_GROUPS: RoleGroup[] = [
    { id: "custom", label: "Custom roles", description: "Roles your organization made." },
    { id: "administration", label: "Administration", description: "Run the organization, a branch or its settings." },
    { id: "delivery", label: "Management and delivery", description: "Plan and run projects, tasks and the team." },
    { id: "sales-support", label: "Sales and support", description: "Leads, deals, proposals and customer support." },
    { id: "finance-legal", label: "Finance and legal", description: "Billing, the books, contracts and compliance." },
    { id: "everyone", label: "Everyone", description: "Default access for staff, and read-only access." },
    { id: "guests", label: "Guests", description: "People outside your organization who see only what is shared with them." },
    { id: "portal", label: "Client portal", description: "Your customers' people in the client portal." },
];

const GROUP_BY_SLUG: Record<string, string> = {
    owner: "administration", admin: "administration", "branch-admin": "administration",
    manager: "delivery", "project-manager": "delivery", developer: "delivery",
    "sales-manager": "sales-support", "support-agent": "sales-support",
    "finance-manager": "finance-legal", accountant: "finance-legal", legal: "finance-legal",
    employee: "everyone", viewer: "everyone",
    "external-collaborator": "guests",
};

/** Order inside a group: system roles in this order, then by name. */
const SLUG_ORDER = [...Object.keys(GROUP_BY_SLUG), "customer-owner", "customer-administrator", "customer-manager", "customer-finance", "customer-legal", "customer-viewer"];

export function roleGroupId(role: Role): string {
    if (role.type === "CUSTOMER_PORTAL") return "portal";
    if (!role.is_template) return "custom";
    return GROUP_BY_SLUG[role.slug] ?? "everyone";
}

export function groupRoles(roles: Role[]): { group: RoleGroup; roles: Role[] }[] {
    const rank = (r: Role) => { const i = SLUG_ORDER.indexOf(r.slug); return r.is_template && i >= 0 ? i : 999; };
    return ROLE_GROUPS.map((group) => ({
        group,
        roles: roles.filter((r) => roleGroupId(r) === group.id).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
    })).filter((g) => g.roles.length > 0);
}
