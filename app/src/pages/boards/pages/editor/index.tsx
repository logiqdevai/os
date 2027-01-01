import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft, Braces, ClipboardCheck, Copy, Download, Eye, Figma, FileUp, History, Layers, LayoutTemplate, Loader2, Maximize, MessageSquare, Minus, MoreHorizontal, Play, Plus, Puzzle, Share2,
    SlidersHorizontal, Sparkles, Star, Trash2, WifiOff, Workflow, X,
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
import { useBoardsTrashPeriod } from "@/features/boards/hooks/use-boards-trash-period";
import { useSessionData } from "@/features/session/hooks/use-session";
import { personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { BoardKindFormOptions, BoardRoleFormOptions } from "@/config/constants/dropdowns/boards/boards.options";
import {
    boardKey, useBoard, useDuplicateBoard, useExportBoard, useImportBoardFile, useRestoreBoard, useToggleFavorite, useTrashBoard, useUpdateBoard,
} from "@/features/boards/hooks/use-boards";
import { useBoardFacilitation, useBoardVotes, useCollabLiveRefresh } from "@/features/boards/hooks/use-board-collab";
import { useBoardPlugins } from "@/features/boards/hooks/use-board-extensions";
import { BOARD_IMPORT_ACCEPT, type BoardDetail, type BoardExportFormat, type RoomPeer } from "@/features/boards/interfaces/boards.interfaces";
import type { BoardLive, BoardLiveStatus, BoardTool } from "@/pages/boards/engine/board-live";
import { BoardToolbar } from "@/pages/boards/components/board-toolbar";
import { ShareDialog } from "@/pages/boards/components/share-dialog";
import { CommentsPanel } from "@/pages/boards/components/comments-panel";
import { VersionsPanel } from "@/pages/boards/components/versions-panel";
import { QuickAddDialog } from "@/pages/boards/components/quick-add-dialog";
import { CommentBubbles } from "@/pages/boards/components/comment-bubbles";
import { CollabOverlays } from "@/pages/boards/components/collab-overlays";
import { CanvasActionsButton, CanvasContextMenu, ZoomMenu } from "@/pages/boards/components/canvas-menus";
import { FacilitationMenu } from "@/pages/boards/components/facilitation-menu";
import { ReviewsPanel } from "@/pages/boards/components/reviews-panel";
import { AiDialog } from "@/pages/boards/components/ai-dialog";
import { FigmaImportDialog } from "@/pages/boards/components/figma-import-dialog";
import { ExtensionsDialog } from "@/pages/boards/components/extensions-dialog";
import { DesignPanel } from "@/pages/boards/components/design/design-panel";
import { PrototypePanel } from "@/pages/boards/components/design/prototype-panel";
import { InspectPanel } from "@/pages/boards/components/design/inspect-panel";
import { LayersPanel } from "@/pages/boards/components/design/layers-panel";
import { AssetsPanel } from "@/pages/boards/components/design/assets-panel";
import { VariablesDialog } from "@/pages/boards/components/design/variables-dialog";
import { PresentPlayer } from "@/pages/boards/components/design/present-player";
import { RequestAccess } from "./request-access";
import { PagesBar } from "./pages-bar";
import { Routes } from "@/routes/routes";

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
                <Button variant="outline" onClick={() => navigate(Routes.boards.root)}><ArrowLeft className="size-4" />All boards</Button>
            </div>
        );
    }
    if (board.data.deleted_at) return <TrashedBoard board={board.data} />;
    return <Editor key={`${id}:${board.data.document_epoch}`} board={board.data} initialPage={sp.get("page")} initialNode={sp.get("node")} initialComment={sp.get("comment")} openShare={sp.get("share") === "requests"}
        onReload={() => void qc.invalidateQueries({ queryKey: boardKey(id) })} />;
}

type RightPanel = "design" | "prototype" | "inspect" | "comments" | "versions" | "reviews" | null;
type LeftPanel = "layers" | "assets" | null;
const DESIGN_TABS: { id: "design" | "prototype" | "inspect"; label: string }[] = [{ id: "design", label: "Design" }, { id: "prototype", label: "Prototype" }, { id: "inspect", label: "Inspect" }];
const COLLAB_KINDS = new Set(["reviews", "frames", "votes", "facilitation", "libraries"]);
const RECENT_RESULTS_MS = 30 * 60 * 1000;

function Editor({ board, initialNode, initialComment, openShare, onReload }: { board: BoardDetail; initialPage: string | null; initialNode: string | null; initialComment: string | null; openShare: boolean; onReload: () => void }) {
    const navigate = useNavigate();
    const { toast } = useToast();
    const isMobile = useIsMobile();
    const session = useSessionData();
    const { client } = useRealtime();
    const canCreate = usePermission("boards.boards.create");
    const canTemplates = usePermission("boards.templates.manage");
    const canAi = usePermission("boards.ai.use");
    const canScripts = usePermission("boards.scripts.run");
    const caps = board.capabilities;
    const isDesign = board.kind === "DESIGN";
    const containerRef = useRef<HTMLDivElement>(null);
    const liveRef = useRef<BoardLive | null>(null);
    const [live, setLive] = useState<BoardLive | null>(null);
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
    const [panel, setPanel] = useState<RightPanel>(initialComment ? "comments" : isDesign && !isMobile ? "design" : null);
    const [left, setLeft] = useState<LeftPanel>(isDesign && !isMobile ? "layers" : null);
    const [focusThread, setFocusThread] = useState<string | null>(initialComment);
    const [shareOpen, setShareOpen] = useState(openShare);
    const [quickAdd, setQuickAdd] = useState(false);
    const [variablesOpen, setVariablesOpen] = useState(false);
    const [aiOpen, setAiOpen] = useState(false);
    const [figmaOpen, setFigmaOpen] = useState(false);
    const [extensions, setExtensions] = useState<{ plugin: string | null; tab?: "plugins" | "script" } | null>(null);
    const [present, setPresent] = useState<{ mode: "prototype" | "slides"; startId?: string } | null>(null);
    const [following, setFollowing] = useState(true);
    const [trashing, setTrashing] = useState(false);
    const [title, setTitle] = useState(board.title);
    const update = useUpdateBoard();
    const favorite = useToggleFavorite();
    const duplicate = useDuplicateBoard();
    const trash = useTrashBoard();
    const trashPeriod = useBoardsTrashPeriod();
    const exportBoard = useExportBoard();
    const importFile = useImportBoardFile();
    const fileRef = useRef<HTMLInputElement>(null);
    const facilitation = useBoardFacilitation(board.id);
    const votes = useBoardVotes(board.id);
    const plugins = useBoardPlugins({ enabled: true }, canEdit);
    useCollabLiveRefresh(board.id);

    useEffect(() => setTitle(board.title), [board.title]);
    const myName = session ? personName(session.user) : "Someone";
    const myColor = useMemo(() => PEER_COLORS[Math.abs([...(session?.user.id ?? "x")].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % PEER_COLORS.length], [session?.user.id]);

    // Mount the engine (lazy chunk: CanvasKit + OpenPencil load only on this page).
    useEffect(() => {
        if (!client || !containerRef.current) return;
        let disposed = false;
        let mounted: BoardLive | null = null;
        void import("@/pages/boards/engine/board-live").then(({ mountBoardLive }) => {
            if (disposed || !containerRef.current) return;
            try {
                mounted = mountBoardLive({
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
                        if (e.kind === "deleted") { toast({ title: "This board was moved to the trash" }); navigate(Routes.boards.root); return; }
                        if (COLLAB_KINDS.has(e.kind)) { window.dispatchEvent(new CustomEvent("board:collab", { detail: { board_id: e.board_id, kind: e.kind } })); return; }
                        if (e.kind === "access") liveRef.current?.refreshRole();
                        onReload();
                    },
                });
                liveRef.current = mounted;
                setLive(mounted);
                if (initialNode) setTimeout(() => mounted?.selectNode(initialNode), 1200);
            } catch (e) {
                setEngineError((e as Error).message);
            }
        }).catch((e: Error) => setEngineError(e.message));
        return () => { disposed = true; mounted?.dispose(); liveRef.current = null; setLive(null); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client, board.id]);

    // Spotlight: follow the presenter unless I stopped following.
    const spotlight = facilitation.data?.spotlight ?? null;
    useEffect(() => { setFollowing(true); }, [spotlight?.peer_id]);
    useEffect(() => {
        if (!live) return;
        live.follow(spotlight && spotlight.peer_id !== live.peerId && following ? spotlight.peer_id : null);
    }, [live, spotlight, following]);

    const saveTitle = useCallback(() => {
        const t = title.trim();
        if (!t || t === board.title) { setTitle(board.title); return; }
        update.mutate({ id: board.id, title: t });
    }, [title, board.id, board.title, update]);

    const doExport = async (format: BoardExportFormat, opts: { page?: boolean; scale?: number; code?: "tailwind" | "jsx" } = {}) => {
        const node = selection.length === 1 && ["PNG", "JPG", "WEBP", "SVG", "PDF", "HTML", "CODE"].includes(format) ? selection[0] : undefined;
        const res = await exportBoard.mutateAsync({ id: board.id, format, page: opts.page || node ? currentPage || undefined : undefined, node, scale: opts.scale, code: opts.code });
        const url = URL.createObjectURL(res.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    const onImport = async (file: File | undefined) => {
        if (!file) return;
        const ext = file.name.toLowerCase().split(".").pop() ?? "";
        const into = ["svg", "csv", "mmd", "mermaid", "excalidraw"].includes(ext) && canEdit;
        const res = await importFile.mutateAsync({ file, ...(into ? { board_id: board.id } : {}) });
        if (into) toast({ title: "Added to the board" });
        else { toast({ title: "Imported as a new board" }); navigate(Routes.boards.board(res.board_id)); }
    };

    const stickySelected = useMemo(() => {
        if (!live || !selection.length) return false;
        return selection.every((sid) => (live.editor.graph.getNode(sid) as { type?: string } | undefined)?.type === "STICKY");
    }, [selection, live]);

    const openVote = votes.data?.find((v) => v.status === "OPEN");
    const recentVote = openVote ?? votes.data?.find((v) => v.status === "CLOSED" && v.closed_at && Date.now() - Date.parse(v.closed_at) < RECENT_RESULTS_MS);
    const menuPlugins = (plugins.data?.items ?? []).filter((p) => p.enabled);

    const designTabs = (
        <div className="flex shrink-0 items-center gap-0.5 border-b px-2 py-1.5" role="tablist" aria-label="Design panels">
            {DESIGN_TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={panel === t.id} onClick={() => setPanel(t.id)}
                    className={cn("rounded-md px-2 py-1 text-xs font-medium", panel === t.id ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}>{t.label}</button>
            ))}
            {!isMobile && <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Close panel" onClick={() => setPanel(null)}><X className="size-3.5" /></Button>}
        </div>
    );
    const panelBody = !live && (panel === "design" || panel === "prototype" || panel === "inspect") ? <div className="space-y-2 p-3"><Skeleton className="h-6" /><Skeleton className="h-24" /></div>
        : panel === "design" ? <div className="flex h-full min-h-0 flex-col">{designTabs}<div className="min-h-0 flex-1 overflow-y-auto"><DesignPanel live={live!} canEdit={canEdit} onOpenVariables={() => setVariablesOpen(true)} /></div></div>
            : panel === "prototype" ? <div className="flex h-full min-h-0 flex-col">{designTabs}<div className="min-h-0 flex-1 overflow-y-auto"><PrototypePanel live={live!} canEdit={canEdit} currentPage={currentPage} onPresent={(mode, startId) => setPresent({ mode, startId })} /></div></div>
                : panel === "inspect" ? <div className="flex h-full min-h-0 flex-col">{designTabs}<div className="min-h-0 flex-1 overflow-y-auto"><InspectPanel live={live!} boardId={board.id} canEdit={canEdit} canExport={caps.can_export} /></div></div>
                    : panel === "comments" ? <CommentsPanel board={board} selectedNodeId={selection[0] ?? null} onFocusNode={(nid) => liveRef.current?.selectNode(nid)} focusThreadId={focusThread} />
                        : panel === "versions" ? <VersionsPanel board={board} />
                            : panel === "reviews" ? <ReviewsPanel board={board} live={live} /> : null;
    const leftBody = !live ? <div className="space-y-2 p-3"><Skeleton className="h-6" /><Skeleton className="h-40" /></div> : (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 items-center gap-0.5 border-b px-2 py-1.5" role="tablist" aria-label="Layers and assets">
                {(["layers", "assets"] as const).map((t) => (
                    <button key={t} type="button" role="tab" aria-selected={left === t} onClick={() => setLeft(t)} className={cn("rounded-md px-2 py-1 text-xs font-medium capitalize", left === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}>{t}</button>
                ))}
                {!isMobile && <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Close panel" onClick={() => setLeft(null)}><X className="size-3.5" /></Button>}
            </div>
            <div className="min-h-0 flex-1">{left === "assets" ? <AssetsPanel live={live} boardId={board.id} canEdit={canEdit} currentPage={currentPage} /> : <LayersPanel live={live} canEdit={canEdit} />}</div>
        </div>
    );
    const readOnly = !canEdit;
    const uniquePeers = useMemo(() => {
        const seen = new Map<string, RoomPeer>();
        for (const p of peers) if (!seen.has(p.membership_id)) seen.set(p.membership_id, p);
        return [...seen.values()];
    }, [peers]);
    const toggle = (p: Exclude<RightPanel, null>) => setPanel(panel === p ? null : p);
    const designOpen = panel === "design" || panel === "prototype" || panel === "inspect";

    return (
        <FullScreen className="flex flex-col bg-background text-foreground">
            {/* Header */}
            <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:gap-1.5 sm:px-3">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8 shrink-0" asChild aria-label="All boards"><Link to={Routes.boards.root}><ArrowLeft className="size-4" /></Link></Button>
                    </TooltipTrigger>
                    <TooltipContent>All boards</TooltipContent>
                </Tooltip>
                <HeaderToggle label="Layers and assets" active={!!left} onClick={() => setLeft(left ? null : "layers")} icon={<Layers className="size-4" />} />
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    {caps.can_edit ? (
                        <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setTitle(board.title); (e.target as HTMLInputElement).blur(); } }}
                            className="h-8 min-w-0 max-w-[16rem] flex-1 truncate rounded-md bg-transparent px-1.5 text-sm font-semibold outline-none hover:bg-accent focus:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs" aria-label="Board name" maxLength={200} />
                    ) : <span className="truncate px-1.5 text-sm font-semibold">{board.title}</span>}
                    <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground lg:inline">{getDropdownOptionLabel(BoardKindFormOptions, board.kind)}</span>
                    {readOnly && status !== "connecting" && <span className="hidden shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex"><Eye className="size-3" />{facilitation.data?.locked && (caps.role === "EDITOR" || caps.role === "OWNER") ? "Locked" : caps.role === "COMMENTER" ? "Can comment" : "View only"}</span>}
                    {status === "offline" && <span className="inline-flex shrink-0 items-center gap-1 rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] text-destructive"><WifiOff className="size-3" /><span className="hidden sm:inline">Offline — changes are kept</span></span>}
                    {status === "connecting" && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Connecting" />}
                </div>
                {/* Presence */}
                <div className="hidden items-center -space-x-1.5 md:flex" aria-label="People on this board">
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
                {facilitation.data?.can_facilitate && live && <span className="hidden sm:inline-flex"><FacilitationMenu boardId={board.id} facilitation={facilitation.data} vote={recentVote} peerId={live.peerId} currentPage={currentPage} /></span>}
                {canAi && <span className="hidden sm:inline-flex"><HeaderToggle label="AI" active={aiOpen} onClick={() => setAiOpen(true)} icon={<Sparkles className="size-4" />} /></span>}
                <DropdownMenu>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="hidden size-8 shrink-0 sm:inline-flex" aria-label="Present"><Play className="size-4" /></Button></DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent>Present</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setPresent({ mode: "slides" })}>Present slides (frames)</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setPresent({ mode: "prototype" })}>Play prototype</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                <HeaderToggle label="Design" active={designOpen} onClick={() => setPanel(designOpen ? null : "design")} icon={<SlidersHorizontal className="size-4" />} />
                <HeaderToggle label="Comments" active={panel === "comments"} onClick={() => toggle("comments")} icon={<MessageSquare className="size-4" />} />
                <span className="hidden lg:inline-flex"><HeaderToggle label="Design reviews" active={panel === "reviews"} onClick={() => toggle("reviews")} icon={<ClipboardCheck className="size-4" />} /></span>
                <span className="hidden sm:inline-flex"><HeaderToggle label="Version history" active={panel === "versions"} onClick={() => toggle("versions")} icon={<History className="size-4" />} /></span>
                <Button size="sm" className="h-8 shrink-0" onClick={() => setShareOpen(true)}>
                    <Share2 className="size-4" /><span className="hidden sm:inline">Share</span>
                    {board.pending_access_requests > 0 && <span className="ml-0.5 rounded-full bg-primary-foreground/20 px-1.5 text-[10px]">{board.pending_access_requests}</span>}
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Board menu"><MoreHorizontal className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Your role: {getDropdownOptionLabel(BoardRoleFormOptions, caps.role ?? "VIEWER")}{caps.break_glass ? " (admin)" : ""}</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => favorite.mutate({ id: board.id, favorite: !board.is_favorite })}><Star className={cn("size-4", board.is_favorite && "fill-current")} />{board.is_favorite ? "Remove from favorites" : "Add to favorites"}</DropdownMenuItem>
                        <DropdownMenuItem className="sm:hidden" onClick={() => setPanel("versions")}><History className="size-4" />Version history</DropdownMenuItem>
                        <DropdownMenuItem className="lg:hidden" onClick={() => setPanel("reviews")}><ClipboardCheck className="size-4" />Design reviews</DropdownMenuItem>
                        <DropdownMenuItem className="sm:hidden" onClick={() => setPresent({ mode: "slides" })}><Play className="size-4" />Present</DropdownMenuItem>
                        {canAi && <DropdownMenuItem className="sm:hidden" onClick={() => setAiOpen(true)}><Sparkles className="size-4" />AI…</DropdownMenuItem>}
                        {live && <DropdownMenuItem onClick={() => setVariablesOpen(true)}><Braces className="size-4" />Local variables…</DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        {canEdit && <DropdownMenuItem onClick={() => setQuickAdd(true)}><Workflow className="size-4" />Add from text…</DropdownMenuItem>}
                        {(canEdit || canCreate) && (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><FileUp className="size-4" />Import</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="w-52">
                                    {canEdit && <DropdownMenuItem onClick={() => fileRef.current?.click()}><FileUp className="size-4" />From a file…</DropdownMenuItem>}
                                    <DropdownMenuItem onClick={() => setFigmaOpen(true)}><Figma className="size-4" />From Figma…</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                        {caps.can_export && (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Download className="size-4" />Export</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="w-56">
                                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{selection.length === 1 ? "Selected layer or this page" : "This page or the whole board"}</DropdownMenuLabel>
                                    <DropdownMenuItem onClick={() => void doExport("PDF", { page: true })}>PDF</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("PPTX")}>PowerPoint (.pptx)</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("PNG", { page: true, scale: 2 })}>PNG (2×)</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("JPG", { page: true, scale: 2 })}>JPG (2×)</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("SVG", { page: true })}>SVG</DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => void doExport("FIG")}>Figma file (.fig)</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("DRAWIO")}>draw.io</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("HTML", { page: true })}>HTML</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("CODE", { page: true, code: "tailwind" })}>React + Tailwind code</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => void doExport("TOKENS")}>Design tokens (CSS, Tailwind, JSON)</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                        {canEdit && (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger><Puzzle className="size-4" />Plugins</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="w-56">
                                    {menuPlugins.map((p) => <DropdownMenuItem key={p.id} onClick={() => setExtensions({ plugin: p.id })}>{p.name}</DropdownMenuItem>)}
                                    {menuPlugins.length > 0 && <DropdownMenuSeparator />}
                                    <DropdownMenuItem onClick={() => setExtensions({ plugin: null, tab: "plugins" })}>All plugins…</DropdownMenuItem>
                                    {canScripts && <DropdownMenuItem onClick={() => setExtensions({ plugin: null, tab: "script" })}>Run script…</DropdownMenuItem>}
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                        {caps.can_duplicate && canCreate && <DropdownMenuItem onClick={async () => { const d = await duplicate.mutateAsync({ id: board.id }); navigate(Routes.boards.board(d.id)); }}><Copy className="size-4" />Duplicate</DropdownMenuItem>}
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
                <input ref={fileRef} type="file" accept={BOARD_IMPORT_ACCEPT} className="hidden" onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ""; }} />
            </header>

            {/* Body */}
            <div className="relative flex min-h-0 flex-1">
                {left && !isMobile && <aside className="w-60 shrink-0 border-r bg-background">{leftBody}</aside>}
                <div className="relative min-w-0 flex-1 overflow-hidden bg-[color:var(--shell-content)]">
                    <CanvasContextMenu live={live} canEdit={canEdit}>
                        <div ref={containerRef} className="absolute inset-0" data-board-canvas />
                    </CanvasContextMenu>
                    {live && <CommentBubbles live={live} board={board} currentPage={currentPage} onOpenPanel={(tid) => { setFocusThread(tid); setPanel("comments"); }} />}
                    {live && <CollabOverlays live={live} facilitation={facilitation.data} vote={recentVote} myName={myName} boardId={board.id} canVote={caps.can_comment} following={following} onStopFollowing={() => setFollowing((f) => !f)} />}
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
                        {live ? <ZoomMenu live={live} zoom={zoom} /> : <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>}
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Zoom in" onClick={() => liveRef.current?.zoomIn()}><Plus className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Fit to screen" onClick={() => liveRef.current?.zoomToFit()}><Maximize className="size-4" /></Button>
                    </div>
                    <BoardToolbar
                        actions={live ? <CanvasActionsButton live={live} canEdit={canEdit} /> : null}
                        kind={board.kind} tool={tool} canEdit={canEdit} canUndo={history.undo} canRedo={history.redo} stickySelected={stickySelected}
                        onTool={(t) => liveRef.current?.setTool(t)} onUndo={() => liveRef.current?.undo()} onRedo={() => liveRef.current?.redo()}
                        onStickyColor={(hex) => liveRef.current?.setStickyColor(hexToRgb(hex))}
                        onDiagram={() => setQuickAdd(true)}
                    />
                </div>
                {panel && !isMobile && <aside className={cn("shrink-0 border-l bg-background", designOpen ? "w-72" : "w-80")}>{panelBody}</aside>}
            </div>
            {isMobile && (
                <>
                    <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
                        <SheetContent side="bottom" className="z-50 h-[75dvh] p-0">
                            <SheetTitle className="sr-only">Board panel</SheetTitle>
                            <div className="flex h-full flex-col pt-10 [&>*]:min-h-0 [&>*]:flex-1">{panelBody}</div>
                        </SheetContent>
                    </Sheet>
                    <Sheet open={!!left} onOpenChange={(o) => !o && setLeft(null)}>
                        <SheetContent side="left" className="z-50 w-[85vw] max-w-xs p-0">
                            <SheetTitle className="sr-only">Layers and assets</SheetTitle>
                            <div className="flex h-full flex-col pt-10 [&>*]:min-h-0 [&>*]:flex-1">{leftBody}</div>
                        </SheetContent>
                    </Sheet>
                </>
            )}

            <ShareDialog board={board} open={shareOpen} onOpenChange={setShareOpen} />
            {/* Added on this tab's canvas (one undo step); without the engine it falls back to the server. */}
            <QuickAddDialog boardId={board.id} open={quickAdd} onOpenChange={setQuickAdd} local={live} onAdded={() => setTimeout(() => liveRef.current?.zoomToFit(), 600)} />
            {live && <VariablesDialog live={live} open={variablesOpen} onOpenChange={setVariablesOpen} canEdit={canEdit} />}
            {canAi && <AiDialog open={aiOpen} onOpenChange={setAiOpen} boardId={board.id} live={live} canEdit={canEdit} currentPage={currentPage} />}
            <FigmaImportDialog open={figmaOpen} onOpenChange={setFigmaOpen} boardId={board.id} canEdit={canEdit} />
            {canEdit && <ExtensionsDialog open={!!extensions} onOpenChange={(o) => !o && setExtensions(null)} boardId={board.id} live={live} currentPage={currentPage} initialPlugin={extensions?.plugin} initialTab={extensions?.tab} />}
            {present && live && <PresentPlayer live={live} pageId={currentPage} mode={present.mode} startId={present.startId ?? selection[0]} onClose={() => setPresent(null)} />}
            <ConfirmationDialog
                isOpen={trashing}
                onClose={() => setTrashing(false)}
                onConfirm={async () => { await trash.mutateAsync(board.id); setTrashing(false); navigate(Routes.boards.root); }}
                title="Move to trash?"
                description={`“${board.title}” moves to the Boards trash. You can restore it ${trashPeriod.restoreFor}.`}
                confirmText="Move to trash"
                variant="destructive"
                isLoading={trash.isPending}
            />
        </FullScreen>
    );
}

function HeaderToggle({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: ReactNode }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant={active ? "secondary" : "ghost"} size="icon" className="size-8 shrink-0" aria-label={label} aria-pressed={active} onClick={onClick}>{icon}</Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

/** A board in the trash opens as a notice (21 §4): the owner restores it; nobody edits it there. */
function TrashedBoard({ board }: { board: BoardDetail }) {
    const navigate = useNavigate();
    const restore = useRestoreBoard();
    return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Trash2 className="size-8 text-muted-foreground" />
            <div className="text-lg font-semibold">“{board.title}” is in the trash</div>
            <p className="max-w-sm text-sm text-muted-foreground">{board.capabilities.can_manage ? "Restore it to open and edit it again." : "Only its owner can restore it."}</p>
            <div className="flex gap-2">
                <Button variant="outline" onClick={() => navigate(Routes.boards.trash)}><ArrowLeft className="size-4" />Trash</Button>
                {board.capabilities.can_manage && <Button onClick={() => restore.mutate(board.id)} disabled={restore.isPending}>{restore.isPending && <Loader2 className="size-4 animate-spin" />}Restore</Button>}
            </div>
        </div>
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
