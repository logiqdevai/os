import { useState } from "react";
import { Copy, MoreHorizontal, Plus, Shield } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { CollapsibleGroup } from "@/components/ui/collapsible-group";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { useRoles } from "@/features/admin/roles/hooks/use-roles";
import type { Role } from "@/features/admin/roles/interfaces/roles.interfaces";
import { RoleSourceFilterOptions, RoleStatusFilterOptions, RoleTypeFormOptions } from "@/config/constants/dropdowns/admin/access-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { RoleStatusBadge } from "@/pages/admin/components/status-badges";
import { groupRoles } from "@/config/constants/admin/role-groups";
import { CreateRoleDialog } from "./components/create-role-dialog";
import { Routes } from "@/routes/routes";

/**
 * Roles — /admin/roles?source=&status=&q=
 * Grouped by area (config/constants/admin/role-groups.ts): custom roles first, then system roles by job, then the client portal.
 * @perm VIEW users.roles.read · create / clone users.roles.manage
 * @api GET /roles · POST /roles
 */
export default function RolesPage() {
    const { params, search, setSearch, filters, setFilter } = useListParams({ limit: 200 });
    const roles = useRoles({ ...params, page: 1, limit: 200, order_by: "name", order_direction: "asc" });
    const groups = groupRoles(roles.data?.data ?? []);
    const canManage = usePermission("users.roles.manage");
    const [create, setCreate] = useState<{ open: boolean; templateId?: string }>({ open: false });

    const columns: DataTableColumn<Role>[] = [
        {
            key: "name",
            header: "Role",
            cell: (r) => (
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-foreground">{r.name}</span>
                        {r.is_customized && <Badge variant="warning">Customized</Badge>}
                    </div>
                    {r.description && <div className="truncate text-xs text-muted-foreground">{r.description}</div>}
                </div>
            ),
        },
        { key: "type", header: "For", hideBelow: "md", className: "w-36", headerClassName: "w-36", cell: (r) => getDropdownOptionLabel(RoleTypeFormOptions, r.type) },
        { key: "perms", header: "Permissions", hideBelow: "sm", className: "w-28 text-right tabular", headerClassName: "w-28 text-right", cell: (r) => r._count?.permissions ?? 0 },
        { key: "members", header: "Assigned", hideBelow: "lg", className: "w-28 text-right tabular", headerClassName: "w-28 text-right", cell: (r) => r._count?.assignments ?? 0 },
        { key: "status", header: "Status", className: "w-32", headerClassName: "w-32", cell: (r) => <RoleStatusBadge status={r.status} /> },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-12",
            headerClassName: "w-12",
            cell: (r) =>
                canManage && r.type !== "CUSTOMER_PORTAL" && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setCreate({ open: true, templateId: r.id })}><Copy /> Clone as a custom role</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ),
        },
    ];

    return (
        <Page>
            <PageHeader
                title="Roles"
                description="Bundles of permissions. You can change the permissions of any role, system roles included; clone one to make a separate role."
                actions={<Can permission="users.roles.manage"><Button onClick={() => setCreate({ open: true })}><Plus /> New role</Button></Can>}
            />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search roles…">
                <Select value={filters.source ?? "all"} onValueChange={(v) => setFilter("source", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Filter by source"><SelectValue /></SelectTrigger>
                    <SelectContent>{RoleSourceFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                    <SelectContent>{RoleStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            {roles.isPending ? (
                <ListSkeleton rows={8} />
            ) : roles.error ? (
                <ErrorState error={roles.error} onRetry={() => roles.refetch()} />
            ) : groups.length === 0 ? (
                <EmptyState card icon={Shield} title="No roles match" description="Clear the filters to see every role." />
            ) : (
                <div className="space-y-3">
                    {groups.map(({ group, roles: list }) => (
                        <CollapsibleGroup
                            key={group.id}
                            defaultOpen
                            title={group.label}
                            count={list.length}
                            meta={<span className="truncate text-xs text-muted-foreground">{group.description}</span>}
                        >
                            <DataTable bare columns={columns} data={list} rowKey={(r) => r.id} rowHref={(r) => Routes.admin.role(r.id)} />
                        </CollapsibleGroup>
                    ))}
                </div>
            )}
            <CreateRoleDialog open={create.open} templateId={create.templateId} onOpenChange={(o) => setCreate((c) => ({ ...c, open: o }))} />
        </Page>
    );
}
