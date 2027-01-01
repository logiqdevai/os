import { useMemo, useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import { Building2, Plus, Star } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Can } from "@/components/access/can";
import { useArchiveBranch, useBranches, useRestoreBranch } from "@/features/admin/branches/hooks/use-branches";
import type { Branch } from "@/features/admin/branches/interfaces/branches.interfaces";
import { cn } from "@/lib/utils";
import { BranchFormDialog } from "./components/branch-form-dialog";
import { BranchDetailPanel } from "./components/branch-detail-panel";
import { Routes } from "@/routes/routes";

/**
 * Branches — /admin/branches/:id (tree on the left, detail on the right; stacked on phones)
 * @perm VIEW organizations.branches.read · create/edit/archive organizations.branches.manage
 * @api GET /branches · GET /branches/:id · POST /branches · PATCH /branches/:id · POST /branches/:id/archive|restore
 */
export default function BranchesPage() {
    const { id } = useParams();
    const active = useBranches({ limit: 500 });
    const archived = useBranches({ limit: 500, archived: "true" });
    const restore = useRestoreBranch();
    const archive = useArchiveBranch();
    const [form, setForm] = useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });
    const [archiving, setArchiving] = useState<Branch | null>(null);

    /** Active and archived branches in one tree (archived ones carry a badge), ordered by the ancestor path of names. */
    const rows = useMemo(() => {
        // Keyed by id: while an archive/restore is optimistic or refetching, a branch can sit in both lists for a moment.
        const byId = new Map([...(active.data?.data ?? []), ...(archived.data?.data ?? [])].map((b) => [b.id, b]));
        const list = [...byId.values()];
        const key = (b: Branch) => [...b.path.split("/").filter(Boolean).map((pid) => byId.get(pid)?.name ?? pid), b.name].join(" / ");
        return list.sort((a, b) => key(a).localeCompare(key(b)));
    }, [active.data, archived.data]);
    const selectedId = id ?? rows.find((b) => !b.archived_at)?.id;
    const selected = rows.find((b) => b.id === selectedId) ?? null;
    const pending = active.isPending || archived.isPending;
    const error = active.error ?? archived.error;

    return (
        <Page width="wide">
            <PageHeader
                title="Branches"
                description="Offices, regions and units. Roles and data can be limited to a branch."
                actions={<Can permission="organizations.branches.manage"><Button onClick={() => setForm({ open: true, branch: null })}><Plus /> New branch</Button></Can>}
            />
            <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                    {pending && <ListSkeleton rows={5} />}
                    {error && <ErrorState error={error} onRetry={() => { active.refetch(); archived.refetch(); }} />}
                    {!pending && !error && rows.length === 0 && <EmptyState compact icon={Building2} title="No branches" />}
                    <nav aria-label="Branches" className="max-h-[60vh] space-y-0.5 overflow-y-auto p-1.5">
                        {rows.map((b) => {
                            const isSelected = b.id === selectedId;
                            return (
                                <NavLink
                                    key={b.id}
                                    to={Routes.admin.branch(b.id)}
                                    aria-current={isSelected ? "page" : undefined}
                                    className={cn(
                                        "flex h-9 min-w-0 items-center gap-2 rounded-md px-2.5 text-[13px] text-body transition-colors hover:bg-border-soft hover:text-foreground",
                                        isSelected && "bg-[color-mix(in_oklab,var(--brand)_12%,transparent)] font-medium text-foreground hover:bg-[color-mix(in_oklab,var(--brand)_16%,transparent)]",
                                        b.archived_at && !isSelected && "text-muted-foreground"
                                    )}
                                >
                                    {Array.from({ length: b.depth }).map((_, i) => <span key={i} aria-hidden className="w-3.5 flex-none" />)}
                                    <Building2 className={cn("size-4 flex-none", isSelected ? "text-[var(--brand)]" : "text-muted-foreground")} />
                                    <span className="min-w-0 truncate">{b.name}</span>
                                    {b.is_headquarters && <Star className="size-3 flex-none fill-current text-violet" aria-label="Headquarters" />}
                                    {b.archived_at && <Badge variant="neutral" className="flex-none">Archived</Badge>}
                                    <span className="ml-auto flex-none text-xs tabular-nums text-ash" title="Members">{b._count?.memberships ?? 0}</span>
                                </NavLink>
                            );
                        })}
                    </nav>
                </div>
                <div className="min-w-0">
                    {selectedId ? (
                        <BranchDetailPanel
                            id={selectedId}
                            onEdit={() => setForm({ open: true, branch: selected })}
                            onArchive={() => selected && setArchiving(selected)}
                            onRestore={() => restore.mutate(selectedId)}
                            restoring={restore.isPending && restore.variables === selectedId}
                        />
                    ) : (
                        !pending && <div className="rounded-lg border border-border bg-card"><EmptyState icon={Building2} title="Pick a branch" description="Select a branch to see its members, teams and settings." /></div>
                    )}
                </div>
            </div>
            <BranchFormDialog open={form.open} onOpenChange={(o) => setForm((f) => ({ ...f, open: o }))} branch={form.branch} branches={active.data?.data ?? []} />
            <ConfirmationDialog
                isOpen={!!archiving}
                onClose={() => setArchiving(null)}
                title={`Archive ${archiving?.name}?`}
                description="It disappears from pickers and stays listed here with an Archived badge. Members keep their other branches; roles scoped to it stop matching new records."
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => { if (!archiving) return; archive.mutate(archiving.id); setArchiving(null); }}
            />
        </Page>
    );
}
