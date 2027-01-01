import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, Copy, Info, Rocket, RotateCcw, Trash2 } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermission } from "@/hooks/use-permission";
import { useAutosave, useFormAutosave, type AutosaveState } from "@/hooks/use-autosave";
import { SaveStatus } from "@/components/ui/save-status";
import { useDeprecateRole, usePublishRole, useResetRole, useRole, useUpdateRole } from "@/features/admin/roles/hooks/use-roles";
import type { PermissionEffect } from "@/features/admin/roles/interfaces/roles.interfaces";
import { roleDetailsSchema, type RoleDetailsFormValues } from "@/features/admin/roles/validation-schemas/roles.schema";
import { RoleTypeFormOptions } from "@/config/constants/dropdowns/admin/access-form.options";
import { ScopeTypeFormOptions } from "@/config/constants/dropdowns/admin/scope-type-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDateTime } from "@/lib/format";
import { RoleStatusBadge } from "@/pages/admin/components/status-badges";
import { CreateRoleDialog } from "../roles/components/create-role-dialog";
import { PermissionMatrix } from "./components/permission-matrix";
import { RoleVersionDialog } from "./components/role-version-dialog";
import { DeleteRoleDialog } from "./components/delete-role-dialog";
import { Routes } from "@/routes/routes";

/**
 * Role detail / editor — /admin/roles/:id
 * @perm VIEW users.roles.read · edit / publish / deprecate / delete / reset users.roles.manage (moving holders on delete: users.roles.assign)
 * System roles: only their permissions can change, for this organization, effective at once (PATCH /roles/:id, reset with
 * POST /roles/:id/reset · MCP users_roles_update / users_roles_reset · audit role.template_customized / role.template_reset).
 * @api GET /roles/:id · PATCH /roles/:id · POST /roles/:id/publish · POST /roles/:id/deprecate · GET /roles/:id/usage · DELETE /roles/:id
 */
export default function RoleDetailPage() {
    const { id } = useParams();
    const role = useRole(id);
    const canManage = usePermission("users.roles.manage");
    const update = useUpdateRole(false);
    const publish = usePublishRole();
    const deprecate = useDeprecateRole();
    const reset = useResetRole();
    const [resetting, setResetting] = useState(false);
    const [perms, setPerms] = useState<Map<string, PermissionEffect>>(new Map());
    const [publishOpen, setPublishOpen] = useState(false);
    const [note, setNote] = useState("");
    const [deprecating, setDeprecating] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [cloneOpen, setCloneOpen] = useState(false);
    const [viewVersion, setViewVersion] = useState<number | null>(null);
    const form = useForm<RoleDetailsFormValues>({ resolver: zodResolver(roleDetailsSchema), defaultValues: { name: "", description: "", default_scope: "ORGANIZATION" } });

    const original = useMemo(() => new Map((role.data?.permissions ?? []).map((p) => [p.permission.key, p.effect] as const)), [role.data]);
    // Loaded once per role; afterwards the editor is the source of truth (a refresh after an autosave never overwrites edits).
    const roleId = role.data?.id;
    useEffect(() => {
        if (!role.data) return;
        setPerms(new Map(original));
        form.reset({ name: role.data.name, description: role.data.description ?? "", default_scope: role.data.default_scope });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roleId, form]);

    // System roles: only their permissions are editable (not the Owner role); custom roles: everything until deprecated.
    const permsReadOnly = !role.data || !canManage || !role.data.is_editable || role.data.status === "DEPRECATED";
    const readOnly = permsReadOnly || !!role.data?.is_template;
    const permsDirty = perms.size !== original.size || [...perms].some(([k, e]) => original.get(k) !== e);

    /**
     * Autosave (no Save button): details save after a short pause, permission ticks right after you stop clicking.
     * On a published role the change applies to its holders right away, as the old Save did.
     */
    const detailsAutosave = useFormAutosave(form, (v) => update.mutateAsync({ id: roleId as string, name: v.name, description: v.description, default_scope: v.default_scope }), { enabled: !readOnly });
    const permsAutosave = useAutosave({
        value: [...perms].sort(([a], [b]) => a.localeCompare(b)),
        enabled: !permsReadOnly && permsDirty,
        delay: 600,
        save: (list) => update.mutateAsync({ id: roleId as string, permissions: list.map(([key, effect]) => ({ key, effect })) }),
    });
    const busy = (s: AutosaveState) => s.status === "pending" || s.status === "saving" || s.status === "error";
    const unsaved = busy(detailsAutosave) || busy(permsAutosave);

    if (role.isPending) return <PageSkeleton />;
    if (role.error) return <Page><PageHeader title="Role" back={{ to: Routes.admin.roles, label: "Roles" }} /><ErrorState error={role.error} onRetry={() => role.refetch()} /></Page>;
    const r = role.data;
    const save = (e: React.FormEvent) => { e.preventDefault(); detailsAutosave.flush(); };

    return (
        <Page width="wide">
            <PageHeader
                back={{ to: Routes.admin.roles, label: "Roles" }}
                title={r.name}
                meta={<><RoleStatusBadge status={r.status} />{r.is_template ? <Badge variant="secondary">System role</Badge> : <Badge variant="info">Custom</Badge>}{r.is_customized && <Badge variant="warning">Customized</Badge>}{r.version > 0 && <Badge variant="outline">v{r.version}</Badge>}</>}
                description={`${getDropdownOptionLabel(RoleTypeFormOptions, r.type)} role · ${perms.size} permissions · assigned ${r._count.assignments} time${r._count.assignments === 1 ? "" : "s"}${r.template ? ` · cloned from ${r.template.name}` : ""}`}
                actions={
                    <>
                        {canManage && r.type !== "CUSTOMER_PORTAL" && <Button variant="outline" onClick={() => setCloneOpen(true)}><Copy /> Clone</Button>}
                        {r.is_template && !permsReadOnly && (
                            <>
                                <SaveStatus state={permsAutosave} />
                                {r.is_customized && <Button variant="outline" onClick={() => setResetting(true)} disabled={unsaved}><RotateCcw /> Reset to default</Button>}
                            </>
                        )}
                        {canManage && !r.is_template && <Button variant="outline" className="text-danger hover:text-danger" onClick={() => setDeleting(true)} disabled={unsaved}><Trash2 /> Delete</Button>}
                        {!readOnly && (
                            <>
                                <SaveStatus state={permsAutosave.status === "idle" || detailsAutosave.status === "error" ? detailsAutosave : permsAutosave} />
                                {r.status === "PUBLISHED" && <Button variant="destructive" onClick={() => setDeprecating(true)}><Archive /> Deprecate</Button>}
                                <Button onClick={() => { setNote(""); setPublishOpen(true); }} disabled={unsaved}><Rocket /> Publish{r.status === "PUBLISHED" ? " new version" : ""}</Button>
                            </>
                        )}
                    </>
                }
            />

            {r.is_template && (
                <Alert className="mb-4"><Info className="size-4" /><AlertDescription>
                    {!r.is_editable
                        ? "The Owner role always has every permission and cannot be changed."
                        : r.is_customized
                          ? `Your organization changed the permissions of this system role${r.customized_at ? ` (last ${formatDateTime(r.customized_at)})` : ""}. Changes apply right away to everyone who holds it here. Reset to default to go back to the standard set.`
                          : "System role: its name and scope are standard, but you can change its permissions for your organization. Changes save automatically and apply right away to everyone who holds it. Clone it to make a separate role instead."}
                </AlertDescription></Alert>
            )}
            {r.status === "DRAFT" && !r.is_template && <Alert className="mb-4"><Info className="size-4" /><AlertDescription>This role is a draft: it grants nothing until you publish it. Changes save automatically.</AlertDescription></Alert>}
            {r.status === "DEPRECATED" && <Alert className="mb-4"><Info className="size-4" /><AlertDescription>Deprecated: people who hold it keep it, but it cannot be assigned again. Delete it to move them to another role.</AlertDescription></Alert>}

            <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                <div className="space-y-6">
                    <Section title="Details">
                        <Form {...form}>
                            <form onSubmit={save} className="space-y-4 rounded-lg border border-border bg-card p-4">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem><FormLabel>Name</FormLabel><FormControl><Input disabled={readOnly} {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="description" render={({ field }) => (
                                    <FormItem><FormLabel>Description</FormLabel><FormControl><Textarea rows={3} disabled={readOnly} {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="default_scope" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Usually assigned to</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                                            <FormControl><SelectTrigger aria-label="Default scope"><SelectValue /></SelectTrigger></FormControl>
                                            <SelectContent>{ScopeTypeFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </FormItem>
                                )} />
                            </form>
                        </Form>
                    </Section>
                    {r.versions.length > 0 && (
                        <Section title="Published versions" description="Open a version to see the permissions it granted.">
                            <ol className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                                {r.versions.map((v) => (
                                    <li key={v.id}>
                                        <button type="button" onClick={() => setViewVersion(v.version)} className="w-full px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-border-soft focus-visible:bg-border-soft focus-visible:outline-none" aria-label={`View the permissions of version ${v.version}`}>
                                            <div className="flex items-center justify-between gap-2"><span className="font-medium text-foreground">Version {v.version}</span><span className="text-xs text-muted-foreground">{formatDateTime(v.published_at)}</span></div>
                                            {v.note && <p className="text-xs text-muted-foreground">{v.note}</p>}
                                            {v.published_by && <p className="text-xs text-ash">by {v.published_by.user.display_name ?? v.published_by.user.email}</p>}
                                        </button>
                                    </li>
                                ))}
                            </ol>
                        </Section>
                    )}
                </div>
                <Section title="Permissions" description={permsReadOnly ? "What this role allows." : "Tick what this role allows. Use the ban icon for an explicit deny, which overrides every other role."}>
                    <PermissionMatrix value={perms} onChange={setPerms} readOnly={permsReadOnly} original={new Set(original.keys())} />
                </Section>
            </div>

            <Dialog open={publishOpen} onOpenChange={(o) => !publish.isPending && setPublishOpen(o)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Publish {r.name}?</DialogTitle>
                        <DialogDescription>Everyone who holds this role gets exactly these permissions right away. A new version is recorded.</DialogDescription>
                    </DialogHeader>
                    <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed (optional)" aria-label="Version note" maxLength={500} />
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setPublishOpen(false)} disabled={publish.isPending}>Cancel</Button>
                        <Button loading={publish.isPending} onClick={() => publish.mutate({ id: r.id, note: note || undefined }, { onSuccess: () => setPublishOpen(false) })}>Publish</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {!r.is_template && <DeleteRoleDialog roleId={r.id} roleName={r.name} open={deleting} onOpenChange={setDeleting} />}
            <ConfirmationDialog
                isOpen={deprecating}
                onClose={() => setDeprecating(false)}
                title={`Deprecate ${r.name}?`}
                description="Current holders keep it, but it can no longer be assigned. Remove it from members to take access away."
                confirmText="Deprecate"
                variant="destructive"
                isLoading={deprecate.isPending}
                onConfirm={() => deprecate.mutate(r.id, { onSuccess: () => setDeprecating(false) })}
            />
            <ConfirmationDialog
                isOpen={resetting}
                onClose={() => setResetting(false)}
                title={`Reset ${r.name} to default?`}
                description="Your changes to this system role are removed and everyone who holds it gets the standard permissions again, right away."
                confirmText="Reset"
                variant="destructive"
                isLoading={reset.isPending}
                onConfirm={() => reset.mutate(r.id, { onSuccess: (fresh) => { setPerms(new Map(fresh.permissions.map((p) => [p.permission.key, p.effect] as const))); setResetting(false); } })}
            />
            <CreateRoleDialog open={cloneOpen} onOpenChange={setCloneOpen} templateId={r.id} />
            <RoleVersionDialog roleId={r.id} version={viewVersion} onClose={() => setViewVersion(null)} />
        </Page>
    );
}
