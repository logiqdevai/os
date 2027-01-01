import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Boxes, ChevronRight, Download, Eye, FileType2, FolderInput, FolderPlus, FolderTree as FolderTreeIcon, Inbox, LayoutGrid, List, MoreHorizontal, Pencil, Star, Trash2, Upload } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ActiveFilters, FilterMenu, type FilterDef } from "@/components/ui/filter-menu";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { usePermissions } from "@/hooks/use-permission";
import { formatRelative } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { DocumentSourceFilterOptions, DocumentSourceModuleFilterOptions, DocumentSourceOptions, DocumentTypeFilterOptions } from "@/config/constants/dropdowns/files/files.options";
import { ArchivedFilterOptions } from "@/config/constants/dropdowns/shared/archived-filter.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { useArchiveDocument, useCreateFolder, useDeleteDocument, useDeleteFolder, useDocuments, useFolder, useFolderTree, useSetDocumentFavorite, useUnarchiveDocument } from "@/features/files/hooks/use-files";
import type { DocumentRow } from "@/features/files/interfaces/files.interfaces";
import { FileIcon, FolderTree, UploadDialog, formatBytes, openDocument, DocumentThumbnail } from "@/components/files/files-ui";
import { isInternalDrag, useFileDragSource, useFolderDropTarget } from "@/components/files/file-drag";
import { MoveDocumentDialog, MoveFolderDialog, RenameFolderDialog, type FolderRef } from "@/pages/files/components/folder-dialogs";
import { FolderTile } from "./components/folder-tile";
import { Routes } from "@/routes/routes";

const VIEW_KEY = "files.view";

/** Filters of the browser (Filter menu + chips). `status` keeps the URL value `ARCHIVED` of older links. */
const FILTERS: FilterDef[] = [
    { key: "type", label: "Type", icon: FileType2, options: DocumentTypeFilterOptions },
    { key: "source", label: "Source", icon: Inbox, options: DocumentSourceFilterOptions },
    { key: "source_module", label: "From app", icon: Boxes, options: DocumentSourceModuleFilterOptions },
    { key: "status", label: "Archived", icon: Archive, options: ArchivedFilterOptions.map((o) => ({ id: o.id === "archived" ? "ARCHIVED" : "all", label: o.label })) },
];

/** Where a file came from, for the Source column and tiles: "Generated · Proposals". */
const sourceLabel = (d: DocumentRow) => [getDropdownOptionLabel(DocumentSourceOptions, d.source), d.source_module ? getDropdownOptionLabel(ModuleKeyOptions, d.source_module) : null].filter(Boolean).join(" · ");

/**
 * /files?folder=<id>&q=&type=&source=&source_module=&status=ARCHIVED — file browser: folder tree, breadcrumbs, grid (Drive-like
 * tiles for folders and files, thumbnails for images and videos, system folders marked) or list (view persisted), filters by
 * type, source and originating app (a filter or search looks in every folder), drag & drop files and folders onto folders,
 * the tree or the breadcrumbs to move them, drop files from the computer to upload (17 §2–7)
 * @perm VIEW documents.documents.read · upload documents.documents.create · folders (new / rename / move / delete) documents.folders.manage · move file documents.documents.update · archive / unarchive documents.documents.archive · trash documents.documents.delete
 * @api GET /files/folders/tree · GET /files/folders/:id · GET /files/documents?folder_id=&type=&source=&source_module= · POST /files/upload · POST /files/folders · PATCH /files/folders/:id · POST /files/folders/:id/move · POST /files/documents/:id/move · POST /files/documents/:id/archive|unarchive
 */
export default function FileBrowserPage() {
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const folderId = sp.get("folder");
    const { params, setPage, search, setSearch, filters, setFilter, setFilters } = useListParams({ limit: 48 });
    const archived = filters.status === "ARCHIVED";
    /** A search or any filter other than Archived looks in every folder (Drive-like); folders are hidden then. */
    const flat = !!(params.search || params.type || params.source || params.source_module);
    const listParams: Record<string, unknown> = { ...params, folder_id: folderId ?? (flat || archived ? undefined : "root") };
    if (flat) delete listParams.folder_id;
    delete listParams.folder;
    delete listParams.upload;
    const docs = useDocuments(listParams);
    const folder = useFolder(folderId);
    const tree = useFolderTree();
    const p = usePermissions();
    const favorite = useSetDocumentFavorite();
    const trash = useDeleteDocument();
    const archive = useArchiveDocument();
    const unarchive = useUnarchiveDocument();
    const createFolder = useCreateFolder();
    const deleteFolder = useDeleteFolder();
    const dragSource = useFileDragSource();
    const [view, setView] = useState<"grid" | "list">(() => { try { return (localStorage.getItem(VIEW_KEY) as "grid" | "list") || "list"; } catch { return "list"; } });
    const [uploadOpen, setUploadOpen] = useState(sp.get("upload") === "1");
    const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);
    const [pageDrop, setPageDrop] = useState(false);
    const [treeOpen, setTreeOpen] = useState(false);
    const [folderOpen, setFolderOpen] = useState(false);
    const [folderName, setFolderName] = useState("");
    const [trashing, setTrashing] = useState<DocumentRow | null>(null);
    const [deletingFolder, setDeletingFolder] = useState<FolderRef | null>(null);
    const [renaming, setRenaming] = useState<FolderRef | null>(null);
    const [movingFolder, setMovingFolder] = useState<FolderRef | null>(null);
    const [movingDoc, setMovingDoc] = useState<DocumentRow | null>(null);
    const canManageFolders = p.can("documents.folders.manage");
    const canUpload = p.can("documents.documents.create");

    useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* private mode */ } }, [view]);
    useEffect(() => { if (sp.get("upload") === "1") { setUploadOpen(true); setSp((prev) => { const n = new URLSearchParams(prev); n.delete("upload"); return n; }, { replace: true }); } }, [sp, setSp]);

    /** Folders inside the open folder (or the top level), from the cached tree: same order as the tree. */
    const subfolders = useMemo(() => (flat || archived ? [] : (tree.data ?? []).filter((f) => f.parent_folder_id === (folderId ?? null))), [tree.data, folderId, flat, archived]);

    /** Files dragged in from the computer open the upload dialog for this folder. */
    const externalDrop = {
        onDragOver: (e: DragEvent) => { if (!canUpload || isInternalDrag(e) || !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); setPageDrop(true); },
        onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setPageDrop(false); },
        onDrop: (e: DragEvent) => { setPageDrop(false); if (!canUpload || isInternalDrag(e) || !e.dataTransfer.files.length) return; e.preventDefault(); setDroppedFiles(Array.from(e.dataTransfer.files)); setUploadOpen(true); },
    };

    const rowMenu = (d: DocumentRow) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.title}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => navigate(Routes.files.document(d.id))}><Eye /> Preview</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openDocument(d.id, "attachment")}><Download /> Download</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => favorite.mutate({ id: d.id, on: !d.is_favorite })}><Star /> {d.is_favorite ? "Remove from favorites" : "Add to favorites"}</DropdownMenuItem>
                {p.can("documents.documents.update") && <DropdownMenuItem onSelect={() => setMovingDoc(d)}><FolderInput /> Move to…</DropdownMenuItem>}
                {p.can("documents.documents.archive") && (d.status === "ARCHIVED"
                    ? <DropdownMenuItem onSelect={() => unarchive.mutate(d.id)}><ArchiveRestore /> Unarchive</DropdownMenuItem>
                    : <DropdownMenuItem onSelect={() => archive.mutate(d.id)}><Archive /> Archive</DropdownMenuItem>)}
                {p.can("documents.documents.delete") && <><DropdownMenuSeparator /><DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setTrashing(d)}><Trash2 /> Move to trash</DropdownMenuItem></>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
    const drag = (d: DocumentRow) => dragSource({ kind: "document", id: d.id, title: d.title, folder_id: d.folder_id });

    const columns: DataTableColumn<DocumentRow>[] = [
        {
            key: "name",
            header: "Name",
            cell: (d) => (
                <div {...drag(d)} className="flex min-w-0 items-center gap-2">
                    <FileIcon type={d.type_group} />
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5"><span className="truncate font-medium text-foreground">{d.title}</span>{d.is_favorite && <Star className="size-3 shrink-0 fill-warning text-warning" />}{d.legal_hold && <Badge variant="danger">Hold</Badge>}{d.status === "ARCHIVED" && <Badge variant="warning">Archived</Badge>}</div>
                        {d.title !== d.filename && <div className="truncate text-xs text-muted-foreground">{d.filename}</div>}
                    </div>
                </div>
            ),
        },
        { key: "size", header: "Size", cell: (d) => <span className="tabular">{formatBytes(d.size)}</span>, hideBelow: "sm" },
        { key: "source", header: "Source", cell: (d) => <span className="text-muted-foreground">{sourceLabel(d)}</span>, hideBelow: "lg" },
        { key: "folder", header: "Folder", cell: (d) => d.folder?.name ?? <span className="text-muted-foreground">—</span>, hideBelow: "xl" },
        { key: "updated", header: "Updated", cell: (d) => formatRelative(d.updated_at), hideBelow: "md" },
        { key: "actions", header: <span className="sr-only">Actions</span>, className: "w-10", cell: rowMenu },
    ];

    const title = folderId ? folder.data?.name ?? "Folder" : search ? "Search" : archived ? "Archived files" : "All files";
    const empty = !docs.data?.data.length && !subfolders.length;

    return (
        <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="hidden border-r border-border px-3 py-5 lg:block"><div className="sticky top-4 max-h-[calc(100vh-6rem)] overflow-y-auto"><FolderTree activeId={folderId} /></div></aside>
            <div {...externalDrop} className={cn("relative min-w-0", pageDrop && "after:pointer-events-none after:absolute after:inset-2 after:rounded-xl after:border-2 after:border-dashed after:border-info after:bg-info-soft")}>
                <Page>
                    <PageHeader
                        title={title}
                        actions={
                            <>
                                <Sheet open={treeOpen} onOpenChange={setTreeOpen}>
                                    <SheetTrigger asChild><Button variant="outline" className="lg:hidden"><FolderTreeIcon /> Folders</Button></SheetTrigger>
                                    <SheetContent side="left" className="w-[85vw] max-w-sm overflow-y-auto"><SheetHeader><SheetTitle>Folders</SheetTitle></SheetHeader><div className="mt-4"><FolderTree activeId={folderId} onNavigate={() => setTreeOpen(false)} /></div></SheetContent>
                                </Sheet>
                                <Can permission="documents.folders.manage"><Button variant="outline" onClick={() => { setFolderName(""); setFolderOpen(true); }}><FolderPlus /> New folder</Button></Can>
                                <Can permission="documents.documents.create"><Button onClick={() => setUploadOpen(true)}><Upload /> Upload</Button></Can>
                            </>
                        }
                    />
                    {folderId && folder.data?.breadcrumbs && (
                        <nav aria-label="Breadcrumb" className="-mt-3 mb-4 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                            <Crumb id={null} name="All files" />
                            {folder.data.breadcrumbs.map((b) => <span key={b.id} className="flex items-center gap-1"><ChevronRight className="size-3" /><Crumb id={b.id} name={b.name} /></span>)}
                            {canManageFolders && folder.data && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className="ml-2 h-6"><MoreHorizontal /> Folder</Button></DropdownMenuTrigger>
                                    <DropdownMenuContent align="start">
                                        {!folder.data.is_system && <DropdownMenuItem onSelect={() => folder.data && setRenaming(folder.data)}><Pencil /> Rename…</DropdownMenuItem>}
                                        {!folder.data.is_system && <DropdownMenuItem onSelect={() => folder.data && setMovingFolder(folder.data)}><FolderInput /> Move to…</DropdownMenuItem>}
                                        {!folder.data.is_system && <DropdownMenuSeparator />}
                                        <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => folder.data && setDeletingFolder(folder.data)}><Trash2 /> Delete folder</DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </nav>
                    )}
                    <TableToolbar search={search} onSearch={setSearch} placeholder="Search files…">
                        <FilterMenu filters={FILTERS} values={filters} onChange={setFilter} onClear={() => setFilters(Object.fromEntries(FILTERS.map((f) => [f.key, null])))} />
                        <div className="flex rounded-md border border-border p-0.5" role="group" aria-label="View">
                            <Button variant={view === "list" ? "secondary" : "ghost"} size="icon-sm" className="size-7" aria-label="List view" aria-pressed={view === "list"} onClick={() => setView("list")}><List /></Button>
                            <Button variant={view === "grid" ? "secondary" : "ghost"} size="icon-sm" className="size-7" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid /></Button>
                        </div>
                    </TableToolbar>
                    <ActiveFilters filters={FILTERS} values={filters} onRemove={(k) => setFilter(k, null)} onClear={() => setFilters(Object.fromEntries(FILTERS.map((f) => [f.key, null])))} />
                    {flat && <p className="-mt-1 mb-3 text-xs text-muted-foreground">Showing matching files from every folder.</p>}

                    {subfolders.length > 0 && (
                        <section aria-label="Folders" className="mb-5">
                            {view === "grid" && <h2 className="mb-2 text-xs font-medium text-muted-foreground">Folders</h2>}
                            <div className={view === "grid" ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6" : "grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3"}>
                                {subfolders.map((f) => <FolderTile key={f.id} folder={f} variant={view} canManage={canManageFolders} onRename={setRenaming} onMove={setMovingFolder} onDelete={setDeletingFolder} />)}
                            </div>
                        </section>
                    )}

                    {view === "list" ? (
                        (docs.isPending || docs.error || docs.data?.data.length || !subfolders.length) ? (
                            <DataTable
                                columns={columns}
                                data={docs.data?.data}
                                rowKey={(d) => d.id}
                                loading={docs.isFetching}
                                error={docs.error}
                                onRetry={() => docs.refetch()}
                                pagination={docs.data?.pagination}
                                onPageChange={setPage}
                                rowHref={(d) => Routes.files.document(d.id)}
                                empty={archived ? { icon: Archive, title: "No archived files", description: "Archived files are kept and never deleted automatically." } : { icon: Upload, title: flat ? "No files match" : "No files here", description: flat ? "Try another search or filter." : "Upload files, or drag them from your computer onto this page.", action: !flat && canUpload ? <Button size="sm" onClick={() => setUploadOpen(true)}><Upload /> Upload</Button> : undefined }}
                            />
                        ) : null
                    ) : docs.isPending ? <ListSkeleton /> : docs.error ? <ErrorState error={docs.error} onRetry={() => docs.refetch()} /> : empty ? (
                        <div className="rounded-lg border border-border bg-card"><EmptyState icon={archived ? Archive : Upload} title={archived ? "No archived files" : flat ? "No files match" : "No files here"} description={flat ? "Try another search or filter." : canUpload ? "Upload files, or drag them from your computer onto this page." : undefined} /></div>
                    ) : docs.data.data.length > 0 && (
                        <section aria-label="Files">
                            {subfolders.length > 0 && <h2 className="mb-2 text-xs font-medium text-muted-foreground">Files</h2>}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                                {docs.data.data.map((d) => (
                                    <div key={d.id} {...drag(d)} className="group relative flex flex-col rounded-lg border border-border bg-card transition-colors hover:bg-secondary">
                                        <button type="button" onClick={() => navigate(Routes.files.document(d.id))} className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-t-lg bg-secondary/60" aria-label={`Open ${d.title}`}>
                                            <DocumentThumbnail id={d.id} type={d.type_group} title={d.title} />
                                            {d.is_favorite && <Star className="absolute right-2 top-2 size-3.5 fill-warning text-warning" aria-label="Favorite" />}
                                        </button>
                                        <div className="flex items-start gap-1 p-2">
                                            <Link to={Routes.files.document(d.id)} draggable={false} className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5"><FileIcon type={d.type_group} className="size-3.5" /><span className="truncate text-[13px] font-medium text-foreground">{d.title}</span></div>
                                                <div className="truncate text-xs text-muted-foreground">{formatBytes(d.size)} · {formatRelative(d.updated_at)}</div>
                                                {d.source_module && <div className="truncate text-xs text-muted-foreground">{sourceLabel(d)}</div>}
                                            </Link>
                                            {rowMenu(d)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {docs.data.pagination.total_pages > 1 && <div className="mt-4 flex justify-center"><Pagination currentPage={docs.data.pagination.page} totalPages={docs.data.pagination.total_pages} onPageChange={setPage} /></div>}
                        </section>
                    )}
                    {view === "list" && !!subfolders.length && !docs.isPending && !docs.data?.data.length && !docs.error && <p className="text-xs text-muted-foreground">No files in this folder yet.</p>}
                </Page>
            </div>

            <UploadDialog open={uploadOpen} onOpenChange={(o) => { setUploadOpen(o); if (!o) setDroppedFiles(null); }} folderId={folderId} initialFiles={droppedFiles} title={folderId && folder.data ? `Upload to ${folder.data.name}` : undefined} />
            <Dialog open={folderOpen} onOpenChange={(o) => !createFolder.isPending && setFolderOpen(o)}>
                <DialogContent className="sm:max-w-sm">
                    <form onSubmit={(e) => { e.preventDefault(); if (!folderName.trim()) return; createFolder.mutate({ name: folderName.trim(), parent_folder_id: folderId ?? undefined }, { onSuccess: (f) => { setFolderOpen(false); navigate(`${Routes.files.root}?folder=${f.id}`); } }); }} className="space-y-4">
                        <DialogHeader><DialogTitle>New folder</DialogTitle><DialogDescription>{folderId && folder.data ? `Inside ${folder.data.name}` : "At the top level"}</DialogDescription></DialogHeader>
                        <div className="space-y-1.5"><Label htmlFor="folder-name">Name</Label><Input id="folder-name" autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} maxLength={120} /></div>
                        <DialogFooter><Button type="button" variant="ghost" onClick={() => setFolderOpen(false)} disabled={createFolder.isPending}>Cancel</Button><Button type="submit" loading={createFolder.isPending} disabled={!folderName.trim()}>Create</Button></DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            <RenameFolderDialog folder={renaming} onOpenChange={(o) => !o && setRenaming(null)} />
            <MoveFolderDialog folder={movingFolder} onOpenChange={(o) => !o && setMovingFolder(null)} />
            <MoveDocumentDialog document={movingDoc} onOpenChange={(o) => !o && setMovingDoc(null)} />
            <ConfirmationDialog isOpen={!!trashing} onClose={() => setTrashing(null)} title={`Move “${trashing?.title}” to trash?`} description="You can restore it from Trash until it is deleted for good." confirmText="Move to trash" variant="destructive" onConfirm={() => { if (trashing) trash.mutate(trashing.id); setTrashing(null); }} />
            <ConfirmationDialog
                isOpen={!!deletingFolder}
                onClose={() => setDeletingFolder(null)}
                title={`Delete folder “${deletingFolder?.name}”?`}
                description="The folder must be empty. Files under a legal hold block deletion."
                confirmText="Delete folder"
                variant="destructive"
                onConfirm={() => {
                    const f = deletingFolder;
                    setDeletingFolder(null);
                    if (!f) return;
                    deleteFolder.mutate(f.id);
                    if (f.id === folderId) navigate(f.parent_folder_id ? `${Routes.files.root}?folder=${f.parent_folder_id}` : Routes.files.root);
                }}
            />
        </div>
    );
}

/** Breadcrumb link that is also a drop target (drag a file or folder onto "All files" or a parent to move it up). */
function Crumb({ id, name }: { id: string | null; name: string }) {
    const drop = useFolderDropTarget(id);
    return (
        <Link {...drop.props} to={id ? `${Routes.files.root}?folder=${id}` : Routes.files.root} className={cn("rounded px-1 hover:text-foreground", drop.isOver && "bg-info-soft text-foreground ring-1 ring-info")}>{name}</Link>
    );
}
