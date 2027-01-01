import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Info, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { ErrorState } from "@/components/ui/states";
import { toast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/use-permission";
import { getApiErrorMessage } from "@/lib/api-error";
import { personName } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ScopeTypeFormOptions } from "@/config/constants/dropdowns/admin/scope-type-form.options";
import { useAssignableRoles, useDeleteRole, useRoleUsage } from "@/features/admin/roles/hooks/use-roles";
import type { RoleUsageAssignment } from "@/features/admin/roles/interfaces/roles.interfaces";
import { Routes } from "@/routes/routes";

/** Select value for "take the role away, no replacement". */
const REMOVE = "__remove";

function holderName(a: RoleUsageAssignment) {
    return a.membership ? personName(a.membership.user) : a.service_account?.name ?? "Service account";
}

function holdersText(list: RoleUsageAssignment[]) {
    const people = list.filter((a) => a.membership).length;
    const accounts = list.length - people;
    const part = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const parts = [people && part(people, "member", "members"), accounts && part(accounts, "service account", "service accounts")].filter(Boolean);
    return `${parts.join(" and ")} ${list.length === 1 ? "holds" : "hold"}`;
}

function scopeText(a: RoleUsageAssignment) {
    if (a.scope_type === "ORGANIZATION") return "Whole organization";
    const type = getDropdownOptionLabel(ScopeTypeFormOptions, a.scope_type);
    return a.scope_label ? `${type}: ${a.scope_label}` : type;
}

/**
 * Delete a custom role (01 §110). When people hold it, choose their new role: the same one for everyone, or one per member /
 * service account (or remove it without a replacement). Pending invitations that offer the role move to another role or are
 * cancelled. SSO group mappings that grant the role are deleted with it.
 * @perm users.roles.manage · picking replacement roles users.roles.assign
 * @api GET /roles/:id/usage · DELETE /roles/:id
 * @mcp users_roles_usage · users_roles_delete
 */
export function DeleteRoleDialog({ roleId, roleName, open, onOpenChange }: { roleId: string; roleName: string; open: boolean; onOpenChange: (o: boolean) => void }) {
    const navigate = useNavigate();
    const usage = useRoleUsage(roleId, open);
    const canAssign = usePermission("users.roles.assign");
    const roles = useAssignableRoles(open && canAssign);
    const del = useDeleteRole();
    const [mode, setMode] = useState<"all" | "each">("all");
    const [all, setAll] = useState("");
    const [each, setEach] = useState<Record<string, string>>({});
    const [invitations, setInvitations] = useState("");

    useEffect(() => {
        if (!open) return;
        del.reset();
        setMode("all");
        setAll("");
        setEach({});
        setInvitations("");
        // Fresh choices each time the dialog opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, roleId]);

    const options = useMemo(() => (roles.data ?? []).filter((r) => r.id !== roleId), [roles.data, roleId]);
    const data = usage.data;
    const assignments = data?.assignments ?? [];
    const pendingInvites = data?.pending_invitations ?? 0;
    const blocked = (data?.customer_portal_members ?? 0) > 0;
    const choiceOf = (a: RoleUsageAssignment) => (mode === "all" ? all : each[a.id] ?? "");
    const complete = assignments.every((a) => !!choiceOf(a)) && (pendingInvites === 0 || !!invitations);

    const submit = () => {
        if (!data || !complete || blocked) return;
        const pick = (v: string) => (v === REMOVE ? null : v);
        del.mutate(
            {
                id: roleId,
                assignments: assignments.map((a) => ({ assignment_id: a.id, role_id: pick(choiceOf(a)) })),
                ...(pendingInvites > 0 && { invitation_role_id: pick(invitations) }),
            },
            {
                onSuccess: (r) => {
                    onOpenChange(false);
                    const parts = [r.moved && `${r.moved} moved to another role`, r.removed && `${r.removed} removed`, r.invitations_moved && `${r.invitations_moved} invitations moved`, r.invitations_cancelled && `${r.invitations_cancelled} invitations cancelled`].filter(Boolean);
                    toast({ title: `${roleName} deleted`, description: parts.length ? parts.join(" · ") : undefined });
                    navigate(Routes.admin.roles);
                },
            },
        );
    };

    const roleSelect = (value: string, onChange: (v: string) => void, label: string, removeLabel = "No role (remove it)") => (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger aria-label={label} className="w-full sm:w-64"><SelectValue placeholder="Choose…" /></SelectTrigger>
            <SelectContent>
                <SelectItem value={REMOVE}>{removeLabel}</SelectItem>
                {canAssign && options.length > 0 && <SelectSeparator />}
                {canAssign && options.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}{r.is_template ? "" : " (custom)"}</SelectItem>)}
            </SelectContent>
        </Select>
    );

    return (
        <Dialog open={open} onOpenChange={(o) => !del.isPending && onOpenChange(o)}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Delete {roleName}?</DialogTitle>
                    <DialogDescription>The role, its permissions and its version history are deleted for good. This can&apos;t be undone.</DialogDescription>
                </DialogHeader>

                {usage.isPending ? (
                    <div className="space-y-2" role="status" aria-label="Loading who holds the role"><Skeleton className="h-9 w-full" /><Skeleton className="h-24 w-full" /></div>
                ) : usage.error ? (
                    <ErrorState error={usage.error} onRetry={() => usage.refetch()} />
                ) : blocked ? (
                    <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-[13px] text-foreground">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /> {data!.customer_portal_members} customer portal members use this role. Give them another role in the client portal first.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {assignments.length === 0 ? (
                            <p className="text-[13px] text-muted-foreground">Nobody holds this role.</p>
                        ) : (
                            <>
                                <p className="text-[13px] text-foreground">
                                    {holdersText(assignments)} this role. Choose what they get instead.
                                </p>
                                {!canAssign && <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" /> Moving people to another role needs permission to assign roles, so you can only remove it from them.</p>}
                                <Tabs value={mode} onValueChange={(v) => setMode(v as "all" | "each")}>
                                    <TabsList>
                                        <TabsTrigger value="all">Same for everyone</TabsTrigger>
                                        <TabsTrigger value="each">Choose for each</TabsTrigger>
                                    </TabsList>
                                </Tabs>
                                {mode === "all" && (
                                    <div className="space-y-1.5">
                                        <Label>New role for everyone</Label>
                                        {roleSelect(all, setAll, "New role for everyone")}
                                        <p className="text-xs text-muted-foreground">Each person keeps the same scope and end date as before.</p>
                                    </div>
                                )}
                                <ul className="divide-y divide-border-soft rounded-lg border border-border">
                                    {assignments.map((a) => (
                                        <li key={a.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                                            <div className="flex min-w-0 flex-1 items-center gap-2">
                                                {a.membership ? <MemberAvatar person={a.membership.user} size="sm" /> : <span className="grid size-7 place-items-center rounded-full bg-secondary text-muted-foreground"><Bot className="size-4" /></span>}
                                                <div className="min-w-0">
                                                    <div className="truncate text-[13px] font-medium text-foreground">{holderName(a)}</div>
                                                    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                                        {scopeText(a)}
                                                        {a.service_account && <Badge variant="outline">Service account</Badge>}
                                                        {a.from_sso && <Badge variant="outline">From SSO</Badge>}
                                                        {a.membership && a.membership.status !== "ACTIVE" && <Badge variant="neutral">{a.membership.status.toLowerCase()}</Badge>}
                                                    </div>
                                                </div>
                                            </div>
                                            {mode === "each" && roleSelect(each[a.id] ?? "", (v) => setEach((e) => ({ ...e, [a.id]: v })), `New role for ${holderName(a)}`)}
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                        {pendingInvites > 0 && (
                            <div className="space-y-1.5">
                                <Label>{pendingInvites === 1 ? "1 pending invitation offers" : `${pendingInvites} pending invitations offer`} this role</Label>
                                {roleSelect(invitations, setInvitations, "Role for pending invitations", "Cancel the invitations")}
                            </div>
                        )}
                        {(data?.sso_group_mappings ?? 0) > 0 && (
                            <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 size-3.5 shrink-0" /> {data!.sso_group_mappings} SSO group mapping{data!.sso_group_mappings === 1 ? "" : "s"} that grant this role are deleted too. People who got the role from SSO may get a different one at their next sign-in if you map their group again.</p>
                        )}
                    </div>
                )}

                {del.error && <p role="alert" className="text-[13px] text-danger">{getApiErrorMessage(del.error)}</p>}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={del.isPending}>Cancel</Button>
                    <Button variant="destructive" loading={del.isPending} disabled={!data || blocked || !complete} onClick={submit}>Delete role</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
