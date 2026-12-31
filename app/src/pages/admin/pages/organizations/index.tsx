import { useState } from "react";
import { ArrowRightLeft, Building2, Check, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { CreateOrganizationDialog } from "@/components/layout/create-organization-dialog";
import { OrganizationCopyProgress } from "@/components/layout/organization-copy-progress";
import { useTheme } from "@/hooks/use-theme";
import { useSessionData, useSwitchOrganization } from "@/features/session/hooks/use-session";
import { useMyOrganizations, useRemoveOrganization } from "@/features/admin/organizations/hooks/use-organizations";
import type { MyOrganization } from "@/features/admin/organizations/interfaces/organizations.interfaces";
import { formatDate, initials } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";

/**
 * Organizations — /admin/organizations   (spec 01 §25–26 switcher, §103 removal, §149 create from an existing one)
 * @perm VIEW every signed-in member (their own organizations). Remove: organizations.organization.delete in that
 *       organization, hidden when it is the person's only one. Create from an existing one: organizations.organization.copy.
 * @api GET /organizations · POST /auth/switch-organization/:id · DELETE /organization (X-Organization-Id) · POST /auth/organizations
 * @mcp organizations_organization_delete
 * @states loading · error · single organization (no remove) · copy running / done / failed
 * @audit organization.deletion_requested · organization.copied · organization.created
 */
export default function OrganizationsPage() {
    const organizations = useMyOrganizations();
    const session = useSessionData();
    const activeId = session?.active_organization?.id ?? null;
    const switchOrg = useSwitchOrganization();
    const remove = useRemoveOrganization();
    const setOrganization = useAuthStore((s) => s.setOrganization);
    const { resolved } = useTheme();
    const [creating, setCreating] = useState(false);
    const [removing, setRemoving] = useState<MyOrganization | null>(null);
    const list = organizations.data ?? [];

    const confirmRemove = () => {
        if (!removing) return;
        const removed = removing;
        remove.mutate(removed.id, {
            onSuccess: () => {
                setRemoving(null);
                // Removing the organization you are in: continue in another one.
                if (removed.id === activeId) {
                    const next = list.find((o) => o.id !== removed.id);
                    if (next) switchOrg.mutate(next.id);
                    else setOrganization(null);
                }
            },
        });
    };

    return (
        <Page width="narrow">
            <PageHeader
                title="Organizations"
                description="The organizations you belong to. Switch between them, start a new one (optionally from an existing one), or remove one you own."
                actions={<Button onClick={() => setCreating(true)}><Plus /> New organization</Button>}
            />
            <div className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                {organizations.isPending && <ListSkeleton rows={3} />}
                {organizations.error && <ErrorState error={organizations.error} onRetry={() => organizations.refetch()} />}
                {list.map((o) => {
                    const active = o.id === activeId;
                    const logo = resolved === "dark" ? o.logo_dark_url ?? o.logo_url : o.logo_url ?? o.logo_dark_url;
                    const copyRunning = o.copy?.status === "QUEUED" || o.copy?.status === "RUNNING";
                    return (
                        <div key={o.id} className="px-4 py-3">
                            <div className="flex items-center gap-3">
                                <Avatar className="size-9 rounded-md">
                                    {logo && <AvatarImage src={logo} alt="" className="object-contain" />}
                                    <AvatarFallback className="rounded-md bg-muted text-xs font-medium text-muted-foreground">{initials(o.display_name)}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="truncate text-[13px] font-medium text-foreground">{o.display_name}</span>
                                        {active && <Badge variant="success" dot>Current</Badge>}
                                        {copyRunning && <Badge variant="info" dot>Copying</Badge>}
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                        {[o.roles.join(", ") || o.job_title, `${o.active_members} ${o.active_members === 1 ? "member" : "members"}`, `Created ${formatDate(o.created_at)}`].filter(Boolean).join(" · ")}
                                    </div>
                                </div>
                                {!active && (
                                    <Button variant="outline" size="sm" loading={switchOrg.isPending && switchOrg.variables === o.id} disabled={copyRunning} onClick={() => switchOrg.mutate(o.id)}>
                                        <ArrowRightLeft /> Switch
                                    </Button>
                                )}
                                {active && <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"><Check className="size-3.5" /> You are here</span>}
                                {o.can_delete && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${o.display_name}`}><MoreHorizontal /></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            {!active && <DropdownMenuItem onSelect={() => switchOrg.mutate(o.id)}><ArrowRightLeft /> Switch to it</DropdownMenuItem>}
                                            {!active && <DropdownMenuSeparator />}
                                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setRemoving(o)}><Trash2 /> Remove organization</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                            {o.copy && o.copy.status !== "COMPLETED" && (
                                <div className="mt-3 pl-12"><OrganizationCopyProgress copy={o.copy} /></div>
                            )}
                            {o.copy?.status === "COMPLETED" && o.copy.result && (
                                <details className="mt-2 pl-12">
                                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Created from {o.copy.source_organization_name}: see what was copied</summary>
                                    <div className="mt-2"><OrganizationCopyProgress copy={o.copy} /></div>
                                </details>
                            )}
                        </div>
                    );
                })}
                {organizations.data && list.length === 0 && (
                    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                        <Building2 className="size-6" /> You are not a member of any organization.
                    </div>
                )}
            </div>
            {list.length === 1 && <p className="mt-2 text-xs text-muted-foreground">This is your only organization, so it cannot be removed.</p>}

            <CreateOrganizationDialog open={creating} onOpenChange={setCreating} />
            <ConfirmationDialog
                isOpen={!!removing}
                onClose={() => setRemoving(null)}
                title={`Remove ${removing?.display_name}?`}
                description="It is removed for every member at once: nobody can open it or its data anymore, and its API keys and agent connections stop working. Export anything you need first."
                confirmText="Remove organization"
                confirmPhrase={removing?.display_name}
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={confirmRemove}
            />
        </Page>
    );
}
