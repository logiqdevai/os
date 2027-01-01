import { useState } from "react";
import { Archive, ArchiveRestore, ArrowUpCircle, BookOpen, Component, Diamond, LayoutGrid, Library, Loader2, Palette, Plus, Search, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePermission } from "@/hooks/use-permission";
import { useToast } from "@/hooks/use-toast";
import {
    useAcceptLibraryUpdate, useBoardLibraries, useBoardLibraryUpdates, useBoardPublishable, useInsertFromLibrary, usePublishLibrary, useSetLibraryArchived, useSetLibraryUse,
} from "@/features/boards/hooks/use-board-collab";
import type { BoardLibrary, BoardLibraryAssetType } from "@/features/boards/interfaces/board-collab.interfaces";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { graphOf, useLiveVersion, type Node } from "./design-utils";

const ASSET_ICON: Record<BoardLibraryAssetType, typeof Component> = { COMPONENT: Diamond, COMPONENT_SET: LayoutGrid, STYLE: Palette, VARIABLE_COLLECTION: BookOpen };

/**
 * Assets (21 §7): this board's components (click or drag-free insert as an instance at the view's center), and the
 * organization's published libraries: use a library on this board, insert its components, styles and variables, review
 * "Updates available" per asset before accepting, and publish this board as a library.
 * @perm insert: EDITOR · use / accept: EDITOR · publish / archive / restore library: boards.libraries.manage + EDITOR
 * @api GET /boards/:id/libraries · PUT|DELETE /boards/:id/libraries/:libraryId · POST …/insert · GET /boards/:id/library-updates · POST …/accept-update · POST /boards/:id/libraries/publish
 * @mcp boards_libraries_list · boards_library_use · boards_library_insert · boards_library_updates · boards_library_accept_update · boards_library_publish
 */
export function AssetsPanel({ live, boardId, canEdit, currentPage }: { live: BoardLive; boardId: string; canEdit: boolean; currentPage: string }) {
    useLiveVersion(live);
    const [q, setQ] = useState("");
    const [publishing, setPublishing] = useState(false);
    const canPublish = usePermission("boards.libraries.manage") && canEdit;
    const libraries = useBoardLibraries(boardId);
    const updates = useBoardLibraryUpdates(boardId);
    const g = graphOf(live);
    const ed = live.editor as unknown as { createInstanceFromComponent(id: string, x?: number, y?: number, parentId?: string): string | null };

    const local = (() => {
        const out: Node[] = [];
        for (const n of g.getAllNodes()) {
            if ((n.type === "COMPONENT" || n.type === "COMPONENT_SET") && !n.internalOnly) {
                const parent = n.parentId ? g.getNode(n.parentId) : null;
                if (n.type === "COMPONENT" && parent?.type === "COMPONENT_SET") continue;
                // Definitions a library brought in live on the internal page; they show under their library.
                let p: Node | undefined = parent ?? undefined;
                while (p && p.type !== "CANVAS") p = p.parentId ? g.getNode(p.parentId) : undefined;
                if (p?.internalOnly) continue;
                out.push(n);
            }
        }
        return out.sort((a, b) => a.name.localeCompare(b.name));
    })();

    const insertLocal = (n: Node) => {
        const target = n.type === "COMPONENT_SET" ? n.childIds[0] : n.id;
        if (!target) return;
        const c = live.viewportCenter();
        const id = ed.createInstanceFromComponent(target, Math.round(c.x - n.width / 2), Math.round(c.y - n.height / 2), currentPage || undefined);
        if (id) live.select([id]);
    };
    const filter = (name: string) => !q || name.toLowerCase().includes(q.toLowerCase());
    const used = (libraries.data ?? []).filter((l) => l.subscribed);
    const others = (libraries.data ?? []).filter((l) => !l.subscribed && l.board_id !== boardId);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="border-b p-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search assets" className="h-8 pl-7 text-xs" aria-label="Search assets" />
                </div>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
                {(updates.data?.length ?? 0) > 0 && <UpdatesBox boardId={boardId} canEdit={canEdit} updates={updates.data!} />}
                <section>
                    <h3 className="mb-1 px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">This board</h3>
                    {local.filter((n) => filter(n.name)).length === 0 ? (
                        <p className="px-1 text-xs text-muted-foreground">No components yet. Select layers and choose “Create component” in the design panel.</p>
                    ) : local.filter((n) => filter(n.name)).map((n) => (
                        <button key={n.id} type="button" disabled={!canEdit} onClick={() => insertLocal(n)} onDoubleClick={() => live.selectNode(n.id)} title={canEdit ? "Insert an instance (double-click: go to component)" : n.name}
                            className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent">
                            {n.type === "COMPONENT_SET" ? <LayoutGrid className="size-3.5 shrink-0 text-[color:var(--chart-5)]" /> : <Diamond className="size-3.5 shrink-0 text-[color:var(--chart-5)]" />}
                            <span className="truncate">{n.name}</span>
                            {n.type === "COMPONENT_SET" && <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{n.childIds.length} variants</span>}
                        </button>
                    ))}
                </section>
                <section className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Libraries</h3>
                        {canPublish && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]" onClick={() => setPublishing(true)}><Upload className="size-3" />Publish</Button>}
                    </div>
                    {libraries.isPending ? <Skeleton className="h-16 w-full" /> : (
                        <>
                            {used.map((l) => <LibraryBlock key={l.id} lib={l} boardId={boardId} canEdit={canEdit} filter={filter} live={live} currentPage={currentPage} />)}
                            {others.length > 0 && (
                                <div className="space-y-1">
                                    <div className="px-1 text-[11px] text-muted-foreground">Available in your organization</div>
                                    {others.map((l) => <LibraryRow key={l.id} lib={l} boardId={boardId} canEdit={canEdit} />)}
                                </div>
                            )}
                            {!used.length && !others.length && <p className="px-1 text-xs text-muted-foreground">No libraries published in your organization yet.</p>}
                        </>
                    )}
                </section>
            </div>
            {publishing && <PublishDialog boardId={boardId} onClose={() => setPublishing(false)} />}
        </div>
    );
}

function LibraryRow({ lib, boardId, canEdit }: { lib: BoardLibrary; boardId: string; canEdit: boolean }) {
    const use = useSetLibraryUse();
    return (
        <div className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs">
            <Library className="size-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{lib.name}</div>
                <div className="truncate text-[11px] text-muted-foreground">{lib.assets.length} assets · v{lib.latest_version}</div>
            </div>
            {canEdit && <Switch checked={lib.subscribed} disabled={use.isPending} onCheckedChange={(v) => use.mutate({ id: boardId, libraryId: lib.id, use: v })} aria-label={`Use ${lib.name}`} />}
        </div>
    );
}

function LibraryBlock({ lib, boardId, canEdit, filter, live, currentPage }: { lib: BoardLibrary; boardId: string; canEdit: boolean; filter: (n: string) => boolean; live: BoardLive; currentPage: string }) {
    const insert = useInsertFromLibrary();
    const { toast } = useToast();
    const assets = lib.assets.filter((a) => filter(a.name));
    const add = async (key: string, type: BoardLibraryAssetType) => {
        const c = live.viewportCenter();
        const res = await insert.mutateAsync({ id: boardId, libraryId: lib.id, asset_keys: [key], page_key: currentPage || undefined, x: Math.round(c.x), y: Math.round(c.y) });
        if (type === "STYLE" || type === "VARIABLE_COLLECTION") toast({ title: type === "STYLE" ? "Style added to this board" : "Variables added to this board" });
        // The instance arrives through the live room a moment later.
        if (res.instance_ids[0]) setTimeout(() => live.select([res.instance_ids[0]]), 500);
    };
    return (
        <div className="rounded-md border">
            <div className="flex items-center gap-2 border-b px-2 py-1.5">
                <Library className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{lib.name}</span>
                <span className="text-[10px] text-muted-foreground">v{lib.accepted_version}</span>
            </div>
            <div className="p-1">
                {assets.length === 0 && <p className="px-1 py-1 text-[11px] text-muted-foreground">No matching assets.</p>}
                {assets.map((a) => {
                    const Icon = ASSET_ICON[a.type];
                    return (
                        <button key={a.key} type="button" disabled={!canEdit || insert.isPending} onClick={() => void add(a.key, a.type)} title={canEdit ? "Insert" : a.name}
                            className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent">
                            <Icon className="size-3.5 shrink-0 text-[color:var(--chart-5)]" /><span className="truncate">{a.name}</span>
                            {canEdit && <Plus className="ml-auto size-3 shrink-0 text-muted-foreground" />}
                        </button>
                    );
                })}
            </div>
            {canEdit && <LibraryRow lib={lib} boardId={boardId} canEdit={canEdit} />}
        </div>
    );
}

function UpdatesBox({ boardId, canEdit, updates }: { boardId: string; canEdit: boolean; updates: NonNullable<ReturnType<typeof useBoardLibraryUpdates>["data"]> }) {
    const accept = useAcceptLibraryUpdate();
    const { toast } = useToast();
    return (
        <section className="space-y-2 rounded-md border border-[color:var(--chart-1)]/40 bg-[color:var(--chart-1)]/5 p-2">
            <div className="flex items-center gap-1.5 text-xs font-medium"><ArrowUpCircle className="size-3.5 text-[color:var(--chart-1)]" />Updates available</div>
            {updates.map((u) => (
                <div key={u.library_id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{u.name}</span><span className="shrink-0 text-[10px] text-muted-foreground">v{u.from_version} → v{u.to_version}</span></div>
                    {u.notes && <p className="text-[11px] text-muted-foreground">{u.notes}</p>}
                    <ul className="space-y-0.5">
                        {u.changes.map((c) => (
                            <li key={c.key} className="flex items-center gap-1.5 text-[11px]">
                                <span className={c.kind === "removed" ? "text-destructive" : c.kind === "added" ? "text-[color:var(--chart-2)]" : "text-muted-foreground"}>{c.kind}</span>
                                <span className="truncate">{c.previous_name ? `${c.previous_name} → ${c.name}` : c.name}</span>
                            </li>
                        ))}
                    </ul>
                    {canEdit && (
                        <Button size="sm" className="h-7 w-full text-xs" disabled={accept.isPending} onClick={async () => { const r = await accept.mutateAsync({ id: boardId, libraryId: u.library_id }) as { updated: string[] }; toast({ title: `Updated ${r.updated.length} component(s) from ${u.name}` }); }}>
                            {accept.isPending && <Loader2 className="size-3.5 animate-spin" />}Accept all
                        </Button>
                    )}
                </div>
            ))}
        </section>
    );
}

function PublishDialog({ boardId, onClose }: { boardId: string; onClose: () => void }) {
    const pub = useBoardPublishable(boardId);
    const publish = usePublishLibrary();
    const setArchived = useSetLibraryArchived();
    const { toast } = useToast();
    const library = pub.data?.library;
    const [name, setName] = useState("");
    const [notes, setNotes] = useState("");
    const total = (pub.data?.components.length ?? 0) + (pub.data?.styles.length ?? 0) + (pub.data?.collections.length ?? 0);
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Publish library</DialogTitle>
                    <DialogDescription>Everyone in your organization can use this board's components, styles and variables. Boards that use it get an update to review.</DialogDescription>
                </DialogHeader>
                {pub.isPending ? <Skeleton className="h-32" /> : (
                    <div className="space-y-3 text-sm">
                        <div className="space-y-1">
                            <Label htmlFor="lib-name">Library name</Label>
                            <Input id="lib-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={pub.data?.library?.name ?? "Design system"} maxLength={120} />
                        </div>
                        <div className="rounded-md bg-muted/60 p-2 text-xs">
                            <div>{pub.data?.components.length ?? 0} components · {pub.data?.styles.length ?? 0} styles · {pub.data?.collections.length ?? 0} variable collections</div>
                            {pub.data?.library && <div className="mt-1 text-muted-foreground">Currently version {pub.data.library.latest_version}; this publishes version {pub.data.library.latest_version + 1}.</div>}
                        </div>
                        {library && (
                            <div className="flex items-center justify-between gap-2 rounded-md border border-border p-2 text-xs">
                                {library.archived
                                    ? <span className="flex items-center gap-2"><Badge variant="warning">Archived</Badge><span className="text-muted-foreground">Not offered to other boards.</span></span>
                                    : <span className="text-muted-foreground">Other boards can use this library.</span>}
                                <Button variant="ghost" size="sm" className="h-7" disabled={setArchived.isPending} onClick={() => setArchived.mutate({ id: boardId, libraryId: library.id, archived: !library.archived })}>
                                    {library.archived ? <><ArchiveRestore /> Restore library</> : <><Archive /> Archive library</>}
                                </Button>
                            </div>
                        )}
                        <div className="space-y-1">
                            <Label htmlFor="lib-notes">What changed</Label>
                            <Textarea id="lib-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} placeholder="New button variants, darker primary…" />
                        </div>
                    </div>
                )}
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={!total || publish.isPending} onClick={async () => {
                        const r = await publish.mutateAsync({ id: boardId, name: name.trim() || undefined, notes: notes.trim() || undefined });
                        toast({ title: `Published version ${r.version}` });
                        onClose();
                    }}>{publish.isPending && <Loader2 className="size-4 animate-spin" />}Publish</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
