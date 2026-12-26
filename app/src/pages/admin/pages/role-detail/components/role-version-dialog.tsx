import { useMemo } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { useRoleVersion } from "@/features/admin/roles/hooks/use-roles";
import type { PermissionEffect } from "@/features/admin/roles/interfaces/roles.interfaces";
import { formatDateTime } from "@/lib/format";
import { PermissionMatrix } from "./permission-matrix";

const NO_ORIGINAL = new Set<string>();

/**
 * Read-only view of one published version: the permissions the role granted when it was published.
 * @perm users.roles.read · @api GET /roles/:id/versions/:version · @mcp users_roles_version_get
 */
export function RoleVersionDialog({ roleId, version, onClose }: { roleId: string; version: number | null; onClose: () => void }) {
    const snapshot = useRoleVersion(roleId, version);
    const value = useMemo(() => new Map((snapshot.data?.permissions ?? []).map((p) => [p.permission_key, p.effect] as [string, PermissionEffect])), [snapshot.data]);
    const v = snapshot.data;
    const by = v?.published_by ? ` by ${v.published_by.user.display_name ?? v.published_by.user.email}` : "";

    return (
        <Dialog open={version !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{v ? `${v.name} · version ${v.version}` : `Version ${version ?? ""}`}</DialogTitle>
                    <DialogDescription>{v ? `Published ${formatDateTime(v.published_at)}${by} · ${value.size} permissions` : "Permissions as they were published."}</DialogDescription>
                </DialogHeader>
                {v?.note && <p className="rounded-md bg-muted px-3 py-2 text-[13px] text-foreground">{v.note}</p>}
                {snapshot.isPending && <ListSkeleton rows={6} />}
                {snapshot.error && <ErrorState error={snapshot.error} onRetry={() => snapshot.refetch()} />}
                {v && <PermissionMatrix value={value} onChange={() => undefined} readOnly original={NO_ORIGINAL} />}
            </DialogContent>
        </Dialog>
    );
}
