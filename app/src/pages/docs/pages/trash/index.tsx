import { useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore, Layers, Settings2, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { usePermissions } from "@/hooks/use-permission";
import { formatDate, formatRelative } from "@/lib/format";
import { useDeletePage, useDocsTrash, usePageAction } from "@/features/docs/hooks/use-docs";
import type { WikiPageListItem } from "@/features/docs/interfaces/docs.interfaces";
import { usePurgeTrashItem, useRestoreTrashItem, useTrash, useTrashSettings } from "@/features/trash/hooks/use-trash";
import type { TrashItem } from "@/features/trash/interfaces/trash.interfaces";
import { getTrashRetentionLabel } from "@/config/constants/dropdowns/shared/trash-retention.options";
import { TrashRetentionCard } from "@/pages/trash/components/trash-retention-card";
import { DocIcon } from "../../components/docs-ui";

const DAY = 86_400_000;
/** Keys that open the shared trash settings (GET /trash/settings) for Docs. */
const TRASH_KEYS = ["docs.pages.delete", "docs.spaces.manage", "docs.trash.manage"];

/**
 * /docs/trash?tab=deleted|archived|spaces — restore or permanently delete pages and spaces (15 §3). Deleted items stay
 * for the Docs trash period (shared trash), then the daily clean-up deletes them permanently. Archived pages are never
 * deleted automatically.
 * @perm VIEW docs.pages.read · restore pages docs.pages.archive · spaces tab docs.spaces.manage | docs.trash.manage
 *       · delete forever + trash period docs.trash.manage
 * @api GET /docs/trash · POST /docs/pages/:id/restore|unarchive · DELETE /docs/pages/:id · GET /trash?module=BUSINESS_DOCS&type=wiki_space
 *      · POST /trash/wiki_space/:id/restore · DELETE /trash/wiki_space/:id · GET /trash/settings · PUT /trash/settings/BUSINESS_DOCS
 * @mcp docs_pages_restore · docs_trash_list · docs_trash_restore · docs_trash_purge · docs_trash_retention_update
 * @audit wiki_page.restored_from_trash · wiki_page.purged · wiki_space.restored_from_trash · wiki_space.purged
 */
export default function DocsTrashPage() {
    const { params, setPage, filters, setFilter } = useListParams();
    const p = usePermissions();
    const canManage = p.can("docs.trash.manage");
    const canSpaces = p.canAny("docs.spaces.manage", "docs.trash.manage");
    const tab = filters.tab === "archived" ? "archived" : filters.tab === "spaces" && canSpaces ? "spaces" : "deleted";
    const trash = useDocsTrash({ ...params, tab: tab === "archived" ? "archived" : "deleted" });
    const settings = useTrashSettings(p.canAny(...TRASH_KEYS));
    const days = settings.data?.apps.find((a) => a.module === "BUSINESS_DOCS")?.effective_days;
    const action = usePageAction();
    const remove = useDeletePage();
    const [deleting, setDeleting] = useState<WikiPageListItem | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);

    const description =
        tab === "archived" ? "Archived pages are read-only and are never deleted automatically."
            : days === undefined ? "Deleted pages stay here for the Docs trash period, then they are deleted permanently."
                : days === null ? "Deleted pages stay here until someone deletes them forever."
                    : `Deleted pages stay here for ${getTrashRetentionLabel(days)}, then they are deleted permanently.`;
    const purgeDate = (deletedAt: string | null) => (deletedAt && typeof days === "number" ? formatDate(new Date(new Date(deletedAt).getTime() + days * DAY).toISOString()) : "Never automatically");

    const columns: DataTableColumn<WikiPageListItem>[] = [
        { key: "title", header: "Page", cell: (pg) => <div className="flex min-w-0 items-center gap-2"><DocIcon icon={pg.icon} /><div className="min-w-0"><div className="truncate font-medium text-foreground">{pg.title}</div><div className="truncate text-xs text-muted-foreground">{pg.space.name}</div></div></div> },
        { key: "when", header: tab === "deleted" ? "Deleted" : "Archived", cell: (pg) => formatRelative(tab === "deleted" ? pg.deleted_at : pg.archived_at), hideBelow: "sm" },
        ...(tab === "deleted" && days !== undefined ? [{ key: "purge", header: "Deleted forever", hideBelow: "md" as const, cell: (pg: WikiPageListItem) => <span className="text-[13px] text-muted-foreground">{purgeDate(pg.deleted_at)}</span> }] : []),
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            cell: (pg) => (
                <div className="flex justify-end gap-1.5">
                    {p.can("docs.pages.archive") && <Button size="sm" variant="outline" onClick={() => action.mutate({ id: pg.id, action: tab === "deleted" ? "restore" : "unarchive" })}><ArchiveRestore /> Restore</Button>}
                    {tab === "deleted" && canManage && <Button size="sm" variant="outline" className="text-danger" onClick={() => setDeleting(pg)}><Trash2 /> Delete forever</Button>}
                </div>
            ),
        },
    ];

    return (
        <Page>
            <PageHeader
                title="Trash"
                description={description}
                actions={canManage && <Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 /> Settings</Button>}
            />
            <Tabs value={tab} onValueChange={(v) => setFilter("tab", v === "deleted" ? null : v)}>
                <TabsList className="mb-3">
                    <TabsTrigger value="deleted">Deleted</TabsTrigger>
                    <TabsTrigger value="archived">Archived</TabsTrigger>
                    {canSpaces && <TabsTrigger value="spaces">Spaces</TabsTrigger>}
                </TabsList>
            </Tabs>
            <TableToolbar />
            {tab === "spaces" ? (
                <TrashedSpaces page={params.page as number} limit={params.limit as number} canManage={canManage} onPageChange={setPage} />
            ) : (
                <DataTable columns={columns} data={trash.data?.data} rowKey={(pg) => pg.id} loading={trash.isFetching} error={trash.error} onRetry={() => trash.refetch()} pagination={trash.data?.pagination} onPageChange={setPage} empty={{ icon: Trash2, title: tab === "archived" ? "No archived pages" : "Trash is empty", description: <>Pages you {tab === "archived" ? "archive" : "delete"} show up here. <Link className="text-info hover:underline" to="/docs">Back to Docs</Link></> }} />
            )}
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete “${deleting?.title}” forever?`}
                description="The page, its sub-pages, versions and comments are removed permanently. This cannot be undone."
                confirmText="Delete forever"
                variant="destructive"
                onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null); }}
            />
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Trash settings</DialogTitle>
                        <DialogDescription>Applies to pages and spaces deleted in Docs.</DialogDescription>
                    </DialogHeader>
                    <TrashRetentionCard module="BUSINESS_DOCS" bare />
                </DialogContent>
            </Dialog>
        </Page>
    );
}

/** Spaces tab: trashed spaces from the shared Docs trash (mounted only when open, so members without access never call it). */
function TrashedSpaces({ page, limit, canManage, onPageChange }: { page: number; limit: number; canManage: boolean; onPageChange: (page: number) => void }) {
    const spaces = useTrash({ module: "BUSINESS_DOCS", type: "wiki_space", page, limit });
    const restoreItem = useRestoreTrashItem();
    const purgeItem = usePurgeTrashItem();
    const [deletingSpace, setDeletingSpace] = useState<TrashItem | null>(null);

    const spaceColumns: DataTableColumn<TrashItem>[] = [
        { key: "title", header: "Space", cell: (it) => <div className="min-w-0"><div className="truncate font-medium text-foreground">{it.title}</div>{it.subtitle && <div className="truncate text-xs text-muted-foreground">{it.subtitle}</div>}</div> },
        { key: "deleted", header: "Deleted", hideBelow: "sm", cell: (it) => <div className="text-[13px]"><div>{formatRelative(it.deleted_at)}</div>{it.deleted_by && <div className="text-xs text-muted-foreground">by {it.deleted_by.name}</div>}</div> },
        { key: "purge", header: "Deleted forever", hideBelow: "md", cell: (it) => <span className="text-[13px] text-muted-foreground">{it.purge_at ? formatDate(it.purge_at) : "Never automatically"}</span> },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            cell: (it) => (
                <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => restoreItem.mutate({ type: it.type, id: it.id })}><ArchiveRestore /> Restore</Button>
                    {canManage && <Button size="sm" variant="outline" className="text-danger" disabled={!!spaces.data?.legal_hold} title={spaces.data?.legal_hold ? "A legal hold is on" : undefined} onClick={() => setDeletingSpace(it)}><Trash2 /> Delete forever</Button>}
                </div>
            ),
        },
    ];

    return (
        <>
            <DataTable columns={spaceColumns} data={spaces.data?.data} rowKey={(it) => it.id} loading={spaces.isFetching} error={spaces.error} onRetry={() => spaces.refetch()} pagination={spaces.data?.pagination} onPageChange={onPageChange} empty={{ icon: Layers, title: "No spaces in the trash", description: "Spaces you delete show up here with their pages." }} />
            <ConfirmationDialog
                isOpen={!!deletingSpace}
                onClose={() => setDeletingSpace(null)}
                title={`Delete the space “${deletingSpace?.title}” forever?`}
                description="The space and every page in it are removed permanently. This cannot be undone."
                confirmText="Delete forever"
                variant="destructive"
                onConfirm={() => { if (deletingSpace) purgeItem.mutate({ type: deletingSpace.type, id: deletingSpace.id }); setDeletingSpace(null); }}
            />
        </>
    );
}
