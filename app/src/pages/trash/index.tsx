import { useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore, Lock, Settings2, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, NoAccessState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import { getApiErrorStatus } from "@/lib/api-error";
import { useEmptyTrash, usePurgeTrashItem, useRestoreTrashItem, useTrash } from "@/features/trash/hooks/use-trash";
import type { TrashItem, TrashModule } from "@/features/trash/interfaces/trash.interfaces";
import { getTrashRetentionLabel } from "@/config/constants/dropdowns/shared/trash-retention.options";
import { TrashRetentionCard } from "@/components/trash/trash-retention-card";

interface TrashPageProps {
    module: TrashModule;
    /** App name in copy ("CRM"). */
    appLabel: string;
    /** App home, for the empty state link. */
    appPath: string;
}

/**
 * /<app>/trash — the app's trash: deleted records, restorable until the trash period ends; then the daily clean-up
 * deletes them permanently. Archived records are not here (they stay in each list's Archived filter).
 * @perm VIEW any `*.delete` key of the app (that type only) or `<app>.trash.manage` (everything) · restore the same keys
 *       · delete forever, empty, period <app>.trash.manage
 * @api GET /trash?module= · POST /trash/:type/:id/restore · DELETE /trash/:type/:id · POST /trash/empty · PUT /trash/settings/:module
 * @mcp <prefix>_trash_list · _restore · _purge · _empty · _retention_update
 * @states loading · empty · error · no-access · legal hold (no permanent delete)
 * @audit <type>.trashed · <type>.restored_from_trash · <type>.purged · trash.emptied
 */
export default function TrashPage({ module, appLabel, appPath }: TrashPageProps) {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const type = filters.type || undefined;
    const trash = useTrash({ module, type, search: params.search as string | undefined, page: params.page as number, limit: params.limit as number });
    const restore = useRestoreTrashItem();
    const purge = usePurgeTrashItem();
    const empty = useEmptyTrash();
    const [deleting, setDeleting] = useState<TrashItem | null>(null);
    const [emptying, setEmptying] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);

    if (trash.error && getApiErrorStatus(trash.error) === 403) return <Page><PageHeader title="Trash" /><NoAccessState card description={`You cannot see the ${appLabel} trash.`} /></Page>;
    if (trash.error && !trash.data) return <Page><PageHeader title="Trash" /><ErrorState card error={trash.error} onRetry={() => trash.refetch()} /></Page>;

    const d = trash.data;
    const canManage = !!d?.can_manage;
    const blocked = !!d?.legal_hold;
    const total = d?.types.reduce((n, t) => n + t.count, 0) ?? 0;
    const period = d ? getTrashRetentionLabel(d.retention_days) : "";
    const description = !d ? "" : d.retention_days === null ? "Deleted items stay here until someone deletes them permanently." : `Deleted items stay here for ${period}, then they are deleted permanently.`;
    const typeLabel = d?.types.find((t) => t.type === type)?.plural.toLowerCase();

    const columns: DataTableColumn<TrashItem>[] = [
        {
            key: "title",
            header: "Item",
            cell: (it) => (
                <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{it.title}</div>
                    <div className="truncate text-xs text-muted-foreground">{[it.label, it.subtitle].filter(Boolean).join(" · ")}</div>
                </div>
            ),
        },
        { key: "deleted", header: "Deleted", hideBelow: "sm", cell: (it) => <div className="text-[13px]"><div>{formatRelative(it.deleted_at)}</div>{it.deleted_by && <div className="text-xs text-muted-foreground">by {it.deleted_by.name}</div>}</div> },
        { key: "purge", header: "Deleted forever", hideBelow: "md", cell: (it) => <span className="text-[13px] text-muted-foreground">{it.purge_at ? formatDate(it.purge_at) : "Never automatically"}</span> },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            cell: (it) => (
                <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => restore.mutate({ type: it.type, id: it.id })}><ArchiveRestore /> Restore</Button>
                    {canManage && (
                        <Button size="sm" variant="outline" className="text-danger" disabled={blocked} title={blocked ? "A legal hold is on" : undefined} onClick={() => setDeleting(it)}>
                            <Trash2 /> Delete forever
                        </Button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <Page>
            <PageHeader
                title="Trash"
                description={description}
                actions={
                    <div className="flex gap-2">
                        {canManage && <Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 /> Settings</Button>}
                        {canManage && <Button variant="outline" className="text-danger" disabled={!total || blocked} onClick={() => setEmptying(true)}><Trash2 /> Empty trash</Button>}
                    </div>
                }
            />
            {blocked && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-warning-soft p-3 text-[13px] text-warning">
                    <Lock className="mt-0.5 size-4 flex-none" />
                    <span>A legal hold is on (Admin → Data retention): nothing is deleted permanently until it is lifted. Items can still be restored.</span>
                </div>
            )}
            {empty.data && (
                <p role="status" className="mb-3 text-[13px] text-muted-foreground">
                    Deleted {formatNumber(empty.data.purged)} items permanently.{empty.data.failed.length ? ` ${formatNumber(empty.data.failed.length)} could not be deleted because other records still use them.` : ""}
                </p>
            )}
            {d && d.types.length > 1 && (
                <Tabs value={type ?? "all"} onValueChange={(v) => setFilter("type", v === "all" ? null : v)}>
                    <TabsList className="mb-3 flex-wrap">
                        <TabsTrigger value="all">All {total > 0 && <Badge className="ml-1.5">{formatNumber(total)}</Badge>}</TabsTrigger>
                        {d.types.map((t) => (
                            <TabsTrigger key={t.type} value={t.type}>{t.plural} {t.count > 0 && <Badge className="ml-1.5">{formatNumber(t.count)}</Badge>}</TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            )}
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search the trash…" />
            <DataTable
                columns={columns}
                data={d?.data}
                rowKey={(it) => `${it.type}:${it.id}`}
                loading={trash.isFetching}
                error={trash.error}
                onRetry={() => trash.refetch()}
                pagination={d?.pagination}
                onPageChange={setPage}
                empty={{ icon: Trash2, title: search ? "Nothing in the trash matches" : "Trash is empty", description: <>Items you delete in {appLabel} show up here. <Link className="text-info hover:underline" to={appPath}>Back to {appLabel}</Link></> }}
            />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete “${deleting?.title}” forever?`}
                description={`The ${deleting?.label.toLowerCase() ?? "item"} and everything attached to it (notes, tags, custom fields, links) are removed permanently. This cannot be undone.`}
                confirmText="Delete forever"
                variant="destructive"
                onConfirm={() => { if (deleting) purge.mutate({ type: deleting.type, id: deleting.id }); setDeleting(null); }}
            />
            <ConfirmationDialog
                isOpen={emptying}
                onClose={() => setEmptying(false)}
                title={type ? `Delete all trashed ${typeLabel} forever?` : `Empty the ${appLabel} trash?`}
                description={`Everything ${type ? `in this tab` : "in the trash"} is deleted permanently. This cannot be undone.`}
                confirmText="Empty trash"
                confirmPhrase="empty"
                variant="destructive"
                isLoading={empty.isPending}
                onConfirm={() => empty.mutate({ module, type }, { onSettled: () => setEmptying(false) })}
            />
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Trash settings</DialogTitle>
                        <DialogDescription>Applies to everything deleted in {appLabel}.</DialogDescription>
                    </DialogHeader>
                    <TrashRetentionCard module={module} bare />
                </DialogContent>
            </Dialog>
        </Page>
    );
}
