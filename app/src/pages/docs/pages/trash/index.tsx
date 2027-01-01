import { useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore, ClipboardList, Layers, type LucideIcon, Settings2, Trash2, Vote } from "lucide-react";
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
import { TrashRetentionCard } from "@/components/trash/trash-retention-card";
import { DocIcon } from "@/components/docs/docs-ui";
import { Routes } from "@/routes/routes";

const DAY = 86_400_000;
/** Keys that open the shared trash settings (GET /trash/settings) for Docs. */
const TRASH_KEYS = ["docs.pages.delete", "docs.spaces.manage", "docs.forms.delete", "docs.polls.delete", "docs.polls.create", "docs.trash.manage"];

/** Shared-trash tabs (GET /trash?module=BUSINESS_DOCS&type=…): who sees them and the copy of each. */
const SHARED_TABS = {
    spaces: { type: "wiki_space", keys: ["docs.spaces.manage", "docs.trash.manage"], header: "Space", icon: Layers, empty: "No spaces in the trash", emptyText: "Spaces you delete show up here with their pages.", purgeText: "The space and every page in it are removed permanently. This cannot be undone." },
    forms: { type: "custom_form", keys: ["docs.forms.delete", "docs.trash.manage"], header: "Form", icon: ClipboardList, empty: "No forms in the trash", emptyText: "Forms you delete show up here with their responses.", purgeText: "The form and all its responses are removed permanently. This cannot be undone." },
    polls: { type: "wiki_poll", keys: ["docs.polls.delete", "docs.polls.create", "docs.trash.manage"], header: "Poll", icon: Vote, empty: "No polls in the trash", emptyText: "Polls you delete show up here with their votes.", purgeText: "The poll and its votes are removed permanently. This cannot be undone." },
} satisfies Record<string, { type: string; keys: string[]; header: string; icon: LucideIcon; empty: string; emptyText: string; purgeText: string }>;
type SharedTab = keyof typeof SHARED_TABS;

/**
 * /docs/trash?tab=deleted|archived|spaces|forms|polls — restore or permanently delete pages, spaces, forms and polls (15 §3). Deleted items stay
 * for the Docs trash period (shared trash), then the daily clean-up deletes them permanently. Archived pages are never
 * deleted automatically.
 * @perm VIEW docs.pages.read · restore pages docs.pages.archive · spaces tab docs.spaces.manage | docs.trash.manage
 *       · forms tab docs.forms.delete | docs.trash.manage · polls tab docs.polls.delete | docs.polls.create (own polls) | docs.trash.manage
 *       · delete forever + trash period docs.trash.manage
 * @api GET /docs/trash · POST /docs/pages/:id/restore|unarchive · DELETE /docs/pages/:id · GET /trash?module=BUSINESS_DOCS&type=wiki_space|custom_form|wiki_poll
 *      · POST /trash/:type/:id/restore · DELETE /trash/:type/:id · GET /trash/settings · PUT /trash/settings/BUSINESS_DOCS
 * @mcp docs_pages_restore · docs_trash_list · docs_trash_restore · docs_trash_purge · docs_trash_retention_update
 * @audit wiki_page.restored_from_trash · wiki_page.purged · wiki_space|custom_form|wiki_poll .restored_from_trash · .purged
 */
export default function DocsTrashPage() {
    const { params, setPage, filters, setFilter } = useListParams();
    const p = usePermissions();
    const canManage = p.can("docs.trash.manage");
    const sharedTabs = (Object.keys(SHARED_TABS) as SharedTab[]).filter((k) => p.canAny(...SHARED_TABS[k].keys));
    const shared = sharedTabs.find((k) => k === filters.tab);
    const tab = filters.tab === "archived" ? "archived" : shared ?? "deleted";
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
                    {sharedTabs.includes("spaces") && <TabsTrigger value="spaces">Spaces</TabsTrigger>}
                    {sharedTabs.includes("forms") && <TabsTrigger value="forms">Forms</TabsTrigger>}
                    {sharedTabs.includes("polls") && <TabsTrigger value="polls">Polls</TabsTrigger>}
                </TabsList>
            </Tabs>
            <TableToolbar />
            {shared ? (
                <SharedTrashTab key={shared} tab={shared} page={params.page as number} limit={params.limit as number} canManage={canManage} onPageChange={setPage} />
            ) : (
                <DataTable columns={columns} data={trash.data?.data} rowKey={(pg) => pg.id} loading={trash.isFetching} error={trash.error} onRetry={() => trash.refetch()} pagination={trash.data?.pagination} onPageChange={setPage} empty={{ icon: Trash2, title: tab === "archived" ? "No archived pages" : "Trash is empty", description: <>Pages you {tab === "archived" ? "archive" : "delete"} show up here. <Link className="text-info hover:underline" to={Routes.docs.root}>Back to Docs</Link></> }} />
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
                        <DialogDescription>Applies to pages, spaces, forms and polls deleted in Docs.</DialogDescription>
                    </DialogHeader>
                    <TrashRetentionCard module="BUSINESS_DOCS" bare />
                </DialogContent>
            </Dialog>
        </Page>
    );
}

/** Spaces / forms / polls tab: trashed records of one type from the shared Docs trash (mounted only when open, so members without access never call it). */
function SharedTrashTab({ tab, page, limit, canManage, onPageChange }: { tab: SharedTab; page: number; limit: number; canManage: boolean; onPageChange: (page: number) => void }) {
    const cfg = SHARED_TABS[tab];
    const items = useTrash({ module: "BUSINESS_DOCS", type: cfg.type, page, limit });
    const restoreItem = useRestoreTrashItem();
    const purgeItem = usePurgeTrashItem();
    const [deletingItem, setDeletingItem] = useState<TrashItem | null>(null);

    const columns: DataTableColumn<TrashItem>[] = [
        { key: "title", header: cfg.header, cell: (it) => <div className="min-w-0"><div className="truncate font-medium text-foreground">{it.title}</div>{it.subtitle && <div className="truncate text-xs text-muted-foreground">{it.subtitle}</div>}</div> },
        { key: "deleted", header: "Deleted", hideBelow: "sm", cell: (it) => <div className="text-[13px]"><div>{formatRelative(it.deleted_at)}</div>{it.deleted_by && <div className="text-xs text-muted-foreground">by {it.deleted_by.name}</div>}</div> },
        { key: "purge", header: "Deleted forever", hideBelow: "md", cell: (it) => <span className="text-[13px] text-muted-foreground">{it.purge_at ? formatDate(it.purge_at) : "Never automatically"}</span> },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            cell: (it) => (
                <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => restoreItem.mutate({ type: it.type, id: it.id })}><ArchiveRestore /> Restore</Button>
                    {canManage && <Button size="sm" variant="outline" className="text-danger" disabled={!!items.data?.legal_hold} title={items.data?.legal_hold ? "A legal hold is on" : undefined} onClick={() => setDeletingItem(it)}><Trash2 /> Delete forever</Button>}
                </div>
            ),
        },
    ];

    return (
        <>
            <DataTable columns={columns} data={items.data?.data} rowKey={(it) => it.id} loading={items.isFetching} error={items.error} onRetry={() => items.refetch()} pagination={items.data?.pagination} onPageChange={onPageChange} empty={{ icon: cfg.icon, title: cfg.empty, description: cfg.emptyText }} />
            <ConfirmationDialog
                isOpen={!!deletingItem}
                onClose={() => setDeletingItem(null)}
                title={`Delete “${deletingItem?.title}” forever?`}
                description={cfg.purgeText}
                confirmText="Delete forever"
                variant="destructive"
                onConfirm={() => { if (deletingItem) purgeItem.mutate({ type: deletingItem.type, id: deletingItem.id }); setDeletingItem(null); }}
            />
        </>
    );
}
