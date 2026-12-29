import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft, Copy, Download, Eye, FileUp, History, LayoutTemplate, Loader2, Maximize, MessageSquare, Minus, MoreHorizontal, Plus, Share2, Star, Trash2, WifiOff, Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useRealtime } from "@/hooks/use-realtime";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/use-permission";
import { useSessionData } from "@/features/session/hooks/use-session";
import { personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { BoardKindFormOptions, BoardRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import {
    boardKey, useBoard, useDuplicateBoard, useExportBoard, useImportBoardFile, useToggleFavorite, useTrashBoard, useUpdateBoard,
} from "@/features/boards/hooks/use-boards";
import type { BoardDetail, RoomPeer } from "@/features/boards/interfaces/boards.interfaces";
import type { BoardLive, BoardLiveStatus, BoardTool } from "../../engine/board-live";
import { BoardToolbar } from "../../components/board-toolbar";
import { ShareDialog } from "../../components/share-dialog";
import { CommentsPanel } from "../../components/comments-panel";
import { VersionsPanel } from "../../components/versions-panel";
import { QuickAddDialog } from "../../components/quick-add-dialog";
import { RequestAccess } from "./request-access";
import { PagesBar } from "./pages-bar";

type Panel = "comments" | "versions" | null;
const PEER_COLORS = ["#E5484D", "#3E63DD", "#30A46C", "#F76B15", "#8E4EC6", "#12A594", "#D6409F", "#FFB224"];

function hexToRgb(hex: string) {
    const v = hex.replace("#", "");
    return { r: parseInt(v.slice(0, 2), 16) / 255, g: parseInt(v.slice(2, 4), 16) / 255, b: parseInt(v.slice(4, 6), 16) / 255 };
}

/**
 * /boards/:id — the board editor (21 §5–§13): full-screen canvas (OpenPencil engine) with live collaboration, header
 * (title, presence, share, comments, history, menu), floating tool bar, pages bar, zoom; panels open as a side column on
 * desktop and as a sheet on phones. Viewers get a read-only canvas; people without access see "Request access".
 * @perm VIEW boards.boards.read + a board role · edit boards.boards.update + EDITOR · comment boards.comments.create
 * @api GET /boards/:id · POST /boards/:id/room/{join,messages,leave} (+ SSE boards.room.message / boards.room.peer / boards.board.changed)
 * @mcp boards_boards_get · boards_content_outline · boards_tools_run
 * @states loading · no access (request) · deleted · read-only · offline (edits queue) · live
 */
export default function BoardEditorPage() {
    const { id = "" } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [sp] = useSearchParams();
    const qc = useQueryClient();
    const board = useBoard(id);
    const error = board.error as (Error & { status?: number; code?: string; data?: { board?: { title: string; kind: string }; access_request_pending?: boolean; can_request?: boolean } }) | null;

    usePageMetadata({ title: board.data ? `${board.data.title} · Boards` : "Board" });

    if (board.isPending) return <EditorSkeleton />;
    if (error?.status === 403 && error.code === "board_access_required") {
        return <RequestAccess boardId={id} title={error.data?.board?.title} pending={!!error.data?.access_request_pending} canRequest={error.data?.can_request !== false} />;
    }
    if (error || !board.data) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="text-lg font-semibold">{error?.status === 404 ? "Board not found" : "Could not open the board"}</div>
                <p className="max-w-sm text-sm text-muted-foreground">{error?.status === 404 ? "It may have been deleted, or the link is wrong." : error?.message}</p>
                <Button variant="outline" onClick={() => navigate("/boards")}><ArrowLeft className="size-4" />All boards</Button>
            </div>
        );
    }
    return <Editor key={`${id}:${board.data.document_epoch}`} board={board.data} initialPage={sp.get("page")} initialNode={sp.get("node")} initialComment={sp.get("comment")} openShare={sp.get("share") === "requests"}
        onReload={() => void qc.invalidateQueries({ queryKey: boardKey(id) })} />;
}

function Editor({ board, initialNode, initialComment, openShare, onReload }: { board: BoardDetail; initialPage: string | null; initialNode: string | null; initialComment: string | null; openShare: boolean; onReload: () => void }) {
    const navigate = useNavigate();
    const { toast } = useToast();
    const isMobile = useIsMobile();
    const session = useSessionData();
    const { client } = useRealtime();
    const canCreate = usePermission("boards.boards.create");
    const canTemplates = usePermission("boards.templates.manage");
    const caps = board.capabilities;
    const containerRef = useRef<HTMLDivElement>(null);
    const liveRef = useRef<BoardLive | null>(null);
    const [status, setStatus] = useState<BoardLiveStatus>("connecting");
    const [peers, setPeers] = useState<RoomPeer[]>([]);
    const [tool, setTool] = useState<BoardTool>("SELECT");
    const [zoom, setZoom] = useState(1);
    const [selection, setSelection] = useState<string[]>([]);
    const [history, setHistory] = useState({ undo: false, redo: false });
    const [pages, setPages] = useState<{ id: string; name: string }[]>([]);
    const [currentPage, setCurrentPage] = useState("");
    const [canEdit, setCanEdit] = useState(false);
    const [engineError, setEngineError] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(initialComment ? "comments" : null);
    const [shareOpen, setShareOpen] = useState(openShare);
    const [quickAdd, setQuickAdd] = useState(false);
    const [trashing, setTrashing] = useState(false);
    const [title, setTitle] = useState(board.title);
    const update = useUpdateBoard();
    const favorite = useToggleFavorite();
    const duplicate = useDuplicateBoard();
    const trash = useTrashBoard();
    const exportBoard = useExportBoard();
    const importFile = useImportBoardFile();
    const fileRef = useRef<HTMLInputElement>(null);

    useEffect(() => setTitle(board.title), [board.title]);
    const myName = session ? personName(session.user) : "Someone";
    const myColor = useMemo(() => PEER_COLORS[Math.abs([...(session?.user.id ?? "x")].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % PEER_COLORS.length], [session?.user.id]);

    // Mount the engine (lazy chunk: CanvasKit + OpenPencil load only on this page).
    useEffect(() => {
        if (!client || !containerRef.current) return;
        let disposed = false;
        let live: BoardLive | null = null;
        void import("../../engine/board-live").then(({ mountBoardLive }) => {
            if (disposed || !containerRef.current) return;
            try {
                live = mountBoardLive({
                    container: containerRef.current, boardId: board.id, realtime: client, name: myName, color: myColor,
                    onStatus: (s) => setStatus(s),
                    onPeers: (p) => setPeers([...p]),
                    onRole: (r) => setCanEdit(r.can_edit),
                    onSelection: setSelection,
                    onTool: setTool,
                    onZoom: setZoom,
                    onPages: (p, cur) => { setPages(p); setCurrentPage(cur); },
                    onHistory: (u, r) => setHistory({ undo: u, redo: r }),
                    onBoardChanged: (e) => {
                        if (e.kind === "deleted") { toast({ title: "This board was moved to the trash" }); navigate("/boards"); return; }
                        onReload();
                    },
                });
                liveRef.current = live;
                if (initialNode) setTimeout(() => live?.selectNode(initialNode), 1200);
            } catch (e) {
                setEngineError((e as Error).message);
            }
        }).catch((e: Error) => setEngineError(e.message));
        return () => { disposed = true; live?.dispose(); liveRef.current = null; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client, board.id]);

    const saveTitle = useCallback(() => {
        const t = title.trim();
        if (!t || t === board.title) { setTitle(board.title); return; }
        update.mutate({ id: board.id, title: t });
    }, [title, board.id, board.title, update]);

    const doExport = async (format: "FIG" | "SVG") => {
        const res = await exportBoard.mutateAsync({ id: board.id, format, page: format === "SVG" ? currentPage || undefined : undefined });
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    const onImport = async (file: File | undefined) => {
        if (!file) return;
        if (file.name.toLowerCase().endsWith(".fig")) {
            const res = await importFile.mutateAsync({ file });
            toast({ title: "Imported as a new board" });
            navigate(`/boards/${res.board_id}`);
        } else {
            await importFile.mutateAsync({ file, board_id: board.id });
            toast({ title: "Added to the board" });
        }
    };

    const stickySelected = useMemo(() => {
        const live = liveRef.current;
        if (!live || !selection.length) return false;
        return selection.every((sid) => (live.editor.graph.getNode(sid) as { type?: string } | undefined)?.type === "STICKY");
    }, [selection]);

    const panelBody = panel === "comments"
        ? <CommentsPanel board={board} selectedNodeId={selection[0] ?? null} onFocusNode={(nid) => liveRef.current?.selectNode(nid)} focusThreadId={initialComment} />
        : panel === "versions" ? <VersionsPanel board={board} /> : null;
    const readOnly = !canEdit;
    const uniquePeers = useMemo(() => {
        const seen = new Map<string, RoomPeer>();
        for (const p of peers) if (!seen.has(p.membership_id)) seen.set(p.membership_id, p);
        return [...seen.values()];
    }, [peers]);

    return (
        <FullScreen className="flex flex-col bg-background text-foreground">
            {/* Header */}
            <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:gap-2 sm:px-3">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8 shrink-0" asChild aria-label="All boards"><Link to="/boards"><ArrowLeft className="size-4" /></Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>All boards</TooltipContent>
                </Tooltip>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    {caps.can_edit ? (
                        <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setTitle(board.title); (e.target as HTMLInputElement).blur(); } }}
                            className="h-8 min-w-0 max-w-[16rem] flex-1 truncate rounded-md bg-transparent px-1.5 text-sm font-semibold outline-none hover:bg-accent focus:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs" aria-label="Board name" maxLength={200} />
                    ) : <span className="truncate px-1.5 text-sm font-semibold">{board.title}</span>}
                    <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground md:inline">{getDropdownOptionLabel(BoardKindFormOptions, board.kind)}</span>
                    {readOnly && status !== "connecting" && <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex"><Eye className="size-3" />{caps.role === "COMMENTER" ? "Can comment" : "View only"}</span>}
                    {status === "offline" && <span className="inline-flex shrink-0 items-center gap-1 rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] text-destructive"><WifiOff className="size-3" /><span className="hidden sm:inline">Offline — changes are kept</span></span>}
                    {status === "connecting" && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Connecting" />}
                </div>
                {/* Presence */}
                <div className="hidden items-center -space-x-1.5 sm:flex" aria-label="People on this board">
                    {uniquePeers.slice(0, 4).map((p) => (
                        <Tooltip key={p.peer}>
                            <TooltipTrigger asChild>
                                <span className="flex size-7 items-center justify-center rounded-full border-2 border-background text-[10px] font-semibold text-white" style={{ backgroundColor: p.color ?? "#888" }}>{(p.name ?? "?").slice(0, 1).toUpperCase()}</span>
                            </TooltipTrigger>
                            <TooltipContent>{p.name ?? "Someone"}</TooltipContent>
                        </Tooltip>
                    ))}
                    {uniquePeers.length > 4 && <span className="flex size-7 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px]">+{uniquePeers.length - 4}</span>}
                </div>
                <Button variant={panel === "comments" ? "secondary" : "ghost"} size="icon" className="size-8 shrink-0" aria-label="Comments" aria-pressed={panel === "comments"} onClick={() => setPanel(panel === "comments" ? null : "comments")}><MessageSquare className="size-4" /></Button>
                <Button variant={panel === "versions" ? "secondary" : "ghost"} size="icon" className="hidden size-8 shrink-0 sm:inline-flex" aria-label="Version history" aria-pressed={panel === "versions"} onClick={() => setPanel(panel === "versions" ? null : "versions")}><History className="size-4" /></Button>
                <Button size="sm" className="h-8 shrink-0" onClick={() => setShareOpen(true)}>
                    <Share2 className="size-4" /><span className="hidden sm:inline">Share</span>
                    {board.pending_access_requests > 0 && <span className="ml-0.5 rounded-full bg-primary-foreground/20 px-1.5 text-[10px]">{board.pending_access_requests}</span>}
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Board menu"><MoreHorizontal className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Your role: {getDropdownOptionLabel(BoardRoleFormOptions, caps.role ?? "VIEWER")}{caps.break_glass ? " (admin)" : ""}</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => favorite.mutate({ id: board.id, favorite: !board.is_favorite })}><Star className={cn("size-4", board.is_favorite && "fill-current")} />{board.is_favorite ? "Remove from favorites" : "Add to favorites"}</DropdownMenuItem>
                        <DropdownMenuItem className="sm:hidden" onClick={() => setPanel("versions")}><History className="size-4" />Version history</DropdownMenuItem>
                        {canEdit && <DropdownMenuItem onClick={() => setQuickAdd(true)}><Workflow className="size-4" />Add from text…</DropdownMenuItem>}
                        {canEdit && <DropdownMenuItem onClick={() => fileRef.current?.click()}><FileUp className="size-4" />Import file…</DropdownMenuItem>}
                        {caps.can_export && (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Download className="size-4" />Export</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                    <DropdownMenuItem onClick={() => void doExport("FIG")}>Figma file (.fig)</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("SVG")}>SVG of this page</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                        {caps.can_duplicate && canCreate && <DropdownMenuItem onClick={async () => { const d = await duplicate.mutateAsync({ id: board.id }); navigate(`/boards/${d.id}`); }}><Copy className="size-4" />Duplicate</DropdownMenuItem>}
                        {canTemplates && caps.can_edit && <DropdownMenuCheckboxItem checked={board.is_template} onCheckedChange={(v) => update.mutate({ id: board.id, is_template: !!v })}><LayoutTemplate className="mr-2 size-4" />Use as template</DropdownMenuCheckboxItem>}
                        {caps.can_manage && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuCheckboxItem checked={board.editors_can_share} onCheckedChange={(v) => update.mutate({ id: board.id, editors_can_share: !!v })}>Editors can share</DropdownMenuCheckboxItem>
                                <DropdownMenuCheckboxItem checked={board.viewers_can_export} onCheckedChange={(v) => update.mutate({ id: board.id, viewers_can_export: !!v })}>Viewers can export</DropdownMenuCheckboxItem>
                                <DropdownMenuCheckboxItem checked={board.viewers_can_duplicate} onCheckedChange={(v) => update.mutate({ id: board.id, viewers_can_duplicate: !!v })}>Viewers can duplicate</DropdownMenuCheckboxItem>
                            </>
                        )}
                        {caps.can_delete && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setTrashing(true)}><Trash2 className="size-4" />Move to trash</DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
                <input ref={fileRef} type="file" accept=".fig,.svg,.csv,.mmd,.mermaid" className="hidden" onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ""; }} />
            </header>

            {/* Body */}
            <div className="relative flex min-h-0 flex-1">
                <div className="relative min-w-0 flex-1 overflow-hidden bg-[color:var(--shell-content)]">
                    <div ref={containerRef} className="absolute inset-0" data-board-canvas />
                    {status === "connecting" && !engineError && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
                    )}
                    {engineError && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                            <div className="font-medium">The canvas could not start</div>
                            <p className="max-w-sm text-sm text-muted-foreground">{engineError}</p>
                            <Button variant="outline" onClick={() => window.location.reload()}>Reload</Button>
                        </div>
                    )}
                    <PagesBar pages={pages} current={currentPage} canEdit={canEdit} onSwitch={(pid) => liveRef.current?.switchPage(pid)} onAdd={() => liveRef.current?.addPage(`Page ${pages.length + 1}`)} />
                    {/* Zoom */}
                    <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 z-20 hidden items-center rounded-lg border bg-popover shadow-sm md:flex">
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Zoom out" onClick={() => liveRef.current?.zoomOut()}><Minus className="size-4" /></Button>
                        <button type="button" className="w-12 text-center text-xs tabular-nums" onClick={() => liveRef.current?.zoomToFit()} aria-label="Zoom to fit">{Math.round(zoom * 100)}%</button>
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Zoom in" onClick={() => liveRef.current?.zoomIn()}><Plus className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Fit to screen" onClick={() => liveRef.current?.zoomToFit()}><Maximize className="size-4" /></Button>
                    </div>
                    <BoardToolbar
                        kind={board.kind} tool={tool} canEdit={canEdit} canUndo={history.undo} canRedo={history.redo} stickySelected={stickySelected}
                        onTool={(t) => liveRef.current?.setTool(t)} onUndo={() => liveRef.current?.undo()} onRedo={() => liveRef.current?.redo()}
                        onStickyColor={(hex) => liveRef.current?.setStickyColor(hexToRgb(hex))}
                        onDiagram={() => setQuickAdd(true)}
                    />
                </div>
                {panel && !isMobile && <aside className="w-80 shrink-0 border-l bg-background">{panelBody}</aside>}
            </div>
            {isMobile && (
                <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
                    <SheetContent side="bottom" className="z-50 h-[75dvh] p-0">
                        <SheetTitle className="sr-only">{panel === "comments" ? "Comments" : "Version history"}</SheetTitle>
                        {/* Room above the panel's own header for the sheet's close button. */}
                        <div className="flex h-full flex-col pt-10 [&>*]:min-h-0 [&>*]:flex-1">{panelBody}</div>
                    </SheetContent>
                </Sheet>
            )}

            <ShareDialog board={board} open={shareOpen} onOpenChange={setShareOpen} />
            {/* The new layers arrive over the live room a moment later: then show everything. */}
            <QuickAddDialog boardId={board.id} open={quickAdd} onOpenChange={setQuickAdd} onAdded={() => setTimeout(() => liveRef.current?.zoomToFit(), 600)} />
            <ConfirmationDialog
                isOpen={trashing}
                onClose={() => setTrashing(false)}
                onConfirm={async () => { await trash.mutateAsync(board.id); setTrashing(false); navigate("/boards"); }}
                title="Move to trash?"
                description={`“${board.title}” moves to the trash. You can restore it for 30 days.`}
                confirmText="Move to trash"
                variant="destructive"
                isLoading={trash.isPending}
            />
        </FullScreen>
    );
}

function EditorSkeleton() {
    return (
        <FullScreen className="flex flex-col bg-background">
            <div className="flex h-12 items-center gap-2 border-b px-3"><Skeleton className="size-8" /><Skeleton className="h-5 w-48" /><div className="ml-auto flex gap-2"><Skeleton className="size-8" /><Skeleton className="h-8 w-20" /></div></div>
            <div className="relative flex-1 bg-[color:var(--shell-content)]"><Skeleton className="absolute bottom-4 left-1/2 h-11 w-80 -translate-x-1/2 rounded-xl" /></div>
        </FullScreen>
    );
}

/** The editor covers the whole window, above the app shell (rail and bars); dialogs and sheets open above it. */
function FullScreen({ className, children }: { className?: string; children: ReactNode }) {
    return createPortal(<div className={cn("fixed inset-0 z-50", className)}>{children}</div>, document.body);
}
