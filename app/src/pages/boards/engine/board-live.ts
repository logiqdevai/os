/**
 * BoardLive — the browser side of a board (21 §8, §9): the OpenPencil editor and its canvas (a Vue island, the engine's
 * own headless SDK) kept in step with the board's room over our REST + SSE realtime layer.
 *
 * Transport: the room's messages go out as POST /boards/:id/room/messages (batched per frame); the server answers
 * sync-step1 from storage in the response, stores + broadcasts updates, forwards awareness. Messages of other tabs come
 * back as SSE `boards.room.message`. The server is the room's only "peer" for document sync, so a tab gets the document
 * from storage even when nobody else is online, and its offline edits are sent as the diff the server is missing.
 *
 * Everything here is engine code: the React editor page talks to it through the small `BoardLive` API.
 */
import "@open-pencil/core/runtime-assets/install";
import { createApp, defineComponent, h, reactive, type App } from "vue";
import { createDefaultEditorState, createEditor } from "@open-pencil/core";
import { SceneGraph } from "@open-pencil/scene-graph";
import { COLLAB_ACTIONS, RELAY_SERVER_PEER, createActionRegistry, openCollabRoom, type CollabRoom } from "@open-pencil/collab";
import { CanvasRoot, CanvasSurface } from "@open-pencil/vue/canvas";
import { provideEditor } from "@open-pencil/vue";
import { useEditorKeyboard } from "@open-pencil/vue/editor/keyboard";
import { useEditorCommands, type EditorCommandId } from "@open-pencil/vue/editor/commands";
import { useMenuModel, type MenuEntry } from "@open-pencil/vue/editor/menu-model";
import type { RealtimeSource } from "@/lib/realtime/realtime-client";
import { joinRoom, leaveRoom, sendRoomMessages } from "@/features/boards/services/boards.services";
import type { BoardChangedEvent, RoomJoinResult, RoomMessageEvent, RoomPeer, RoomPeerEvent } from "@/features/boards/interfaces/boards.interfaces";

export type Editor = ReturnType<typeof createEditor>;
export type { EditorCommandId, MenuEntry };
export type BoardTool = "SELECT" | "HAND" | "SCALE" | "FRAME" | "SECTION" | "RECTANGLE" | "ELLIPSE" | "LINE" | "POLYGON" | "STAR" | "TEXT" | "STICKY" | "SHAPE_WITH_TEXT" | "CONNECTOR" | "PEN" | "PENCIL";
export type BoardLiveStatus = "connecting" | "live" | "offline" | "error";

/** What a tab shares with the others in the room besides the document. */
export interface PeerPresence { peer: string; name: string; color: string; page: string; cursor: { x: number; y: number } | null; cx: number; cy: number; zoom: number }

export interface BoardLiveOptions {
    container: HTMLElement;
    boardId: string;
    realtime: RealtimeSource;
    /** Shown to the others (presence). */
    name: string;
    color: string;
    onStatus?: (status: BoardLiveStatus, detail?: string) => void;
    onPeers?: (peers: RoomPeer[]) => void;
    onRole?: (join: RoomJoinResult) => void;
    onSelection?: (ids: string[]) => void;
    onTool?: (tool: BoardTool) => void;
    onZoom?: (zoom: number) => void;
    onPages?: (pages: { id: string; name: string }[], current: string) => void;
    onHistory?: (canUndo: boolean, canRedo: boolean) => void;
    /** The document was replaced (version restore) or access changed: the page reloads the board. */
    onBoardChanged?: (event: BoardChangedEvent) => void;
}

export interface BoardLive {
    editor: Editor;
    setTool(tool: BoardTool): void;
    undo(): void;
    redo(): void;
    zoomIn(): void;
    zoomOut(): void;
    zoomToFit(): void;
    switchPage(id: string): void;
    addPage(name?: string): void;
    deleteSelected(): void;
    setStickyColor(rgb: { r: number; g: number; b: number }): void;
    /** Canvas center in scene coordinates (where pasted / generated content goes). */
    viewportCenter(): { x: number; y: number };
    selectedIds(): string[];
    selectNode(id: string): void;
    /** Select without moving the view (layers panel, bubbles). `add` extends the selection. */
    select(ids: string[], add?: boolean): void;
    /** Called (once per frame at most) when the document, selection, page or viewport changes: React panels re-read the editor. */
    subscribe(fn: () => void): () => void;
    /** Mermaid → shapes and connectors at the view's center, as one undo step (Ctrl+Z removes it). */
    addMermaid(source: string): Promise<boolean>;
    /** Lines → a grid of sticky notes at the view's center, as one undo step. */
    addStickies(lines: string[], color: { r: number; g: number; b: number }, columns?: number): string[];
    /** Present frames (selected ones, or every top-level frame of the page) full screen; false when there are none. */
    present(ids?: string[]): boolean;
    presentNext(): void;
    presentPrevious(): void;
    stopPresenting(): void;
    isPresenting(): boolean;
    /** Scene → container pixels (comment bubbles, overlays). */
    canvasToScreen(x: number, y: number): { x: number; y: number };
    /** Absolute bounds of a node in scene coordinates, or null when it is gone / on another page. */
    nodeBounds(id: string): { x: number; y: number; width: number; height: number } | null;
    /** Whether a node is on the page on show. */
    onCurrentPage(id: string): boolean;
    /** This tab's id in the room (presence, spotlight). */
    peerId: string;
    /** Other tabs' live presence: cursor and viewport (21 §5 live cursors, spotlight). */
    presence(): PeerPresence[];
    /** Follow another tab's viewport (spotlight); null stops. */
    follow(peer: string | null): void;
    /** Join again to pick up a changed role (facilitation lock, share change). */
    refreshRole(): void;
    /**
     * The engine's menus for the current selection, as OpenPencil builds them (labels like Hide/Show follow the
     * selection): `canvas` is the right-click menu, `app` the Edit / View / Object / Arrange menus. Read on open.
     */
    menus(): { canvas: MenuEntry[]; app: { label: string; items: MenuEntry[] }[] };
    /** One engine command as a menu entry (label, shortcut, disabled), e.g. "selection.selectParent". */
    command(id: EditorCommandId): MenuEntry;
    runCommand(id: EditorCommandId): void;
    /** Copy (or cut) the selected layers: kept for Paste in this tab and written to the system clipboard. */
    copy(cut?: boolean): Promise<void>;
    /** Paste layers copied here, or Figma / HTML / SVG / text from the system clipboard, at the view's center. */
    paste(): Promise<void>;
    /** Canvas aids (View menu). */
    view(): { guides: boolean; pixelGrid: boolean };
    toggleGuides(): void;
    togglePixelGrid(): void;
    dispose(): void;
}

const b64 = (bytes: Uint8Array) => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
};
const fromB64 = (s: string) => {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
};
const randomId = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36));

export function mountBoardLive(opts: BoardLiveOptions): BoardLive {
    const peerId = randomId();
    const graph = new SceneGraph();
    const firstPage = graph.getPages()[0];
    const editor = createEditor({ graph, state: reactive(createDefaultEditorState(firstPage?.id ?? graph.rootId)) as never, getUserName: () => opts.name } as never) as Editor;
    let canEdit = false;
    let disposed = false;
    let connectionId: string | null = null;
    let joinHandler: ((peer: string) => void) | null = null;
    let leaveHandler: ((peer: string) => void) | null = null;
    let epoch: number | null = null;
    const status = (s: BoardLiveStatus, detail?: string) => { if (!disposed) opts.onStatus?.(s, detail); };

    // --- Outgoing messages: batched per frame, sent in order (one request in flight). ---
    let queue: { ns: string; data: string; to?: string }[] = [];
    let flushing = false;
    let scheduled = false;
    const flush = async () => {
        scheduled = false;
        if (flushing || !queue.length || !connectionId || disposed) return;
        flushing = true;
        const batch = queue;
        queue = [];
        try {
            const { replies } = await sendRoomMessages({ id: opts.boardId, connection_id: connectionId, peer_id: peerId, messages: batch });
            for (const r of replies) registry.deliver(r.ns, fromB64(r.data), r.from);
            status("live");
        } catch (error) {
            const e = error as { status?: number; message?: string };
            if (e.status === 403) {
                // Lost edit access (role changed): reload the board to pick up the new role.
                opts.onBoardChanged?.({ board_id: opts.boardId, kind: "access" });
            } else {
                // Keep what was not sent; retry on the next flush / reconnect.
                queue = [...batch, ...queue];
                status("offline", e.message);
                setTimeout(() => schedule(), 3000);
            }
        } finally {
            flushing = false;
            if (queue.length) schedule();
        }
    };
    const schedule = () => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => void flush());
    };

    const registry = createActionRegistry((ns: string, data: Uint8Array, to?: string) => {
        // Viewers send no document changes (the server refuses them too).
        if (ns === COLLAB_ACTIONS.yjsUpdate && !canEdit) return;
        if (ns !== COLLAB_ACTIONS.syncStep1 && ns !== COLLAB_ACTIONS.yjsUpdate && ns !== COLLAB_ACTIONS.awareness) return;
        queue.push({ ns, data: b64(data), ...(to ? { to } : {}) });
        schedule();
    });

    const transport = {
        makeAction: registry.makeAction,
        onPeerJoin: (handler: (peer: string) => void) => { joinHandler = handler; },
        onPeerLeave: (handler: (peer: string) => void) => { leaveHandler = handler; },
        signalingConnected: () => !!connectionId,
        discoveryMs: 0,
        media: null,
        leave: async () => undefined,
    };

    const roomEditor = {
        get graph() { return editor.graph; },
        isReadOnly: () => !canEdit,
        onEditorEvent: editor.onEditorEvent,
        requestRender: () => editor.requestRender(),
        refreshVariables: (scope: unknown) => (editor as never as { refreshVariables(s: unknown): void }).refreshVariables(scope),
        refreshDocumentSettings: () => (editor as never as { refreshDocumentSettings(): void }).refreshDocumentSettings(),
        adoptChanges: (apply: () => void) => apply(),
        get currentPageId() { return editor.state.currentPageId; },
        switchPage: (pageId: string) => editor.switchPage(pageId),
        get documentName() { return (editor.state as never as { documentName: string }).documentName; },
        setDocumentName: (name: string) => { (editor.state as never as { documentName: string }).documentName = name; },
        onDocumentRenamed: () => () => undefined,
    };

    editor.setReadOnly(true);
    const room: CollabRoom = openCollabRoom({
        roomId: opts.boardId,
        editor: roomEditor as never,
        joinRoom: () => transport as never,
        holdsDocument: false,
        presence: true,
        report: (message: string, error: unknown) => console.warn(`[board] ${message}`, error),
    } as never);

    // --- Incoming: SSE events for this board. ---
    const offs: (() => void)[] = [];
    offs.push(opts.realtime.on("boards.room.message", (raw) => {
        const m = raw as RoomMessageEvent;
        if (m.board_id !== opts.boardId || m.from === peerId) return;
        if (m.to && m.to !== peerId) return;
        if (m.ns === COLLAB_ACTIONS.yjsUpdate || m.ns === COLLAB_ACTIONS.awareness) {
            // Updates of other tabs are relayed by the server: they reach this room as the server peer's.
            registry.deliver(m.ns, fromB64(m.data), m.ns === COLLAB_ACTIONS.yjsUpdate ? RELAY_SERVER_PEER : m.from);
        } else if (m.ns === COLLAB_ACTIONS.versions || m.ns === COLLAB_ACTIONS.comments) {
            window.dispatchEvent(new CustomEvent(`board:${m.ns}`, { detail: { board_id: m.board_id, data: m.data } }));
        }
    }));
    let peers: RoomPeer[] = [];
    const publishPeers = () => opts.onPeers?.(peers);
    offs.push(opts.realtime.on("boards.room.peer", (raw) => {
        const e = raw as RoomPeerEvent;
        if (e.board_id !== opts.boardId) return;
        // `peer` is the tab's peer id (tabs of one browser share the SSE connection).
        if (e.peer === peerId) return;
        peers = peers.filter((p) => p.peer !== e.peer);
        if (e.joined && e.member) peers.push({ peer: e.peer, membership_id: e.member.membership_id, name: e.member.name, color: e.member.color, peer_id: e.peer });
        publishPeers();
    }));
    offs.push(opts.realtime.on("boards.board.changed", (raw) => {
        const e = raw as BoardChangedEvent;
        if (e.board_id === opts.boardId) opts.onBoardChanged?.(e);
    }));

    // --- Join (and re-join after the stream reconnects with a new connection id). ---
    const join = async (connId: string) => {
        if (disposed) return;
        status("connecting");
        try {
            const res = await joinRoom({ id: opts.boardId, connection_id: connId, peer_id: peerId, name: opts.name, color: opts.color });
            if (disposed) return;
            if (epoch !== null && res.epoch !== epoch) {
                // The document was replaced while this tab was away (version restore): start over.
                opts.onBoardChanged?.({ board_id: opts.boardId, kind: "reload" });
                return;
            }
            epoch = res.epoch;
            connectionId = connId;
            canEdit = res.can_edit;
            editor.setReadOnly(!res.can_edit);
            opts.onRole?.(res);
            peers = res.peers.filter((p) => (p.peer_id ?? p.peer) !== peerId);
            publishPeers();
            // The server is the document peer: (re)announcing it makes the room send sync-step1 and its own changes.
            leaveHandler?.(RELAY_SERVER_PEER);
            joinHandler?.(RELAY_SERVER_PEER);
            schedule();
        } catch (error) {
            status("error", (error as Error).message);
        }
    };
    const onReady = (ready: { connection_id: string } | null) => {
        if (!ready) { status("offline"); return; }
        if (ready.connection_id !== connectionId) void join(ready.connection_id);
    };
    offs.push(opts.realtime.onStatus((s, ready) => (s === "open" ? onReady(ready) : status("offline"))));
    if (opts.realtime.status === "open" && opts.realtime.ready) onReady(opts.realtime.ready);

    // First document arrival: show it whole.
    let fitted = false;
    const offChange = room.onChange(() => {
        if (!fitted && room.hasDocument()) {
            fitted = true;
            const pages = editor.graph.getPages();
            if (pages[0] && !pages.some((p: { id: string }) => p.id === editor.state.currentPageId)) void editor.switchPage(pages[0].id);
            setTimeout(() => { editor.zoomToFit(); reportPages(); }, 50);
            status("live");
        }
    });

    // --- Change feed for React panels (layers, inspector, bubbles): coalesced per frame. ---
    const listeners = new Set<() => void>();
    let notifyQueued = false;
    const notify = () => {
        if (notifyQueued || disposed) return;
        notifyQueued = true;
        requestAnimationFrame(() => { notifyQueued = false; for (const fn of listeners) { try { fn(); } catch (e) { console.error("[board] panel update", e); } } });
    };
    for (const ev of ["selection:changed", "history:changed", "node:created", "node:deleted", "node:updated", "node:previewUpdated", "document:read-only-changed"]) {
        offs.push(editor.onEditorEvent(ev as never, (() => notify()) as never));
    }
    offs.push(room.onChange(() => notify()));

    // --- Editor → React state. ---
    const reportPages = () => opts.onPages?.(editor.graph.getPages().map((p: { id: string; name: string }) => ({ id: p.id, name: p.name })), editor.state.currentPageId);
    const reportHistory = () => {
        const u = (editor as never as { undo?: { canUndo?: boolean; canRedo?: boolean } }).undo;
        opts.onHistory?.(!!u?.canUndo, !!u?.canRedo);
    };
    offs.push(editor.onEditorEvent("selection:changed" as never, ((ids: string[]) => opts.onSelection?.([...ids])) as never));
    offs.push(editor.onEditorEvent("history:changed" as never, (() => reportHistory()) as never));
    offs.push(editor.onEditorEvent("node:created" as never, (() => reportPages()) as never));
    offs.push(editor.onEditorEvent("node:deleted" as never, (() => reportPages()) as never));
    offs.push(editor.onEditorEvent("node:updated" as never, (() => reportPages()) as never));

    // --- Canvas: a Vue island with the engine's own canvas + keyboard. ---
    // The keyboard composable injects the editor, so it lives in a child of the component that provides it.
    let commandsApi: ReturnType<typeof useEditorCommands> | null = null;
    let menuApi: ReturnType<typeof useMenuModel> | null = null;
    const Canvas = defineComponent({
        setup() {
            /* eslint-disable react-hooks/rules-of-hooks -- Vue composables, not React hooks */
            useEditorKeyboard({});
            commandsApi = useEditorCommands();
            menuApi = useMenuModel();
            /* eslint-enable react-hooks/rules-of-hooks */
            return () => h(CanvasRoot as never, { onReady: () => editor.zoomToFit() } as never, { default: () => h(CanvasSurface as never, { class: "size-full block", style: "touch-action:none" } as never) });
        },
    });
    const Island = defineComponent({
        setup() {
            provideEditor(editor as never);
            return () => h(Canvas);
        },
    });
    // Dev only: the live editor on window for debugging in the browser console.
    if (import.meta.env.DEV) (window as never as { __boardEditor?: Editor }).__boardEditor = editor;
    const app: App = createApp(Island);
    app.config.errorHandler = (err) => console.error("[board canvas]", err);
    app.mount(opts.container);

    // Tool / zoom changes come from the reactive editor state.
    let lastTool = "";
    let lastZoom = 0;
    let lastPage = "";
    let lastPan = { x: 0, y: 0 };
    const poll = window.setInterval(() => {
        const st = editor.state as never as { activeTool: BoardTool; zoom: number; currentPageId: string };
        const view = editor.state as never as { panX: number; panY: number };
        if (st.activeTool !== lastTool) { lastTool = st.activeTool; opts.onTool?.(st.activeTool); }
        if (Math.abs(st.zoom - lastZoom) > 0.001) { lastZoom = st.zoom; opts.onZoom?.(st.zoom); notify(); }
        if (st.currentPageId !== lastPage) { lastPage = st.currentPageId; reportPages(); notify(); }
        if (view.panX !== lastPan.x || view.panY !== lastPan.y) { lastPan = { x: view.panX, y: view.panY }; notify(); }
        if (following) applyFollow();
        broadcastPresence();
    }, 150);

    // --- Presence: cursor + viewport through the room's awareness (relayed live, never stored). ---
    let cursor: { x: number; y: number } | null = null;
    let lastSent = "";
    let lastSentAt = 0;
    let following: string | null = null;
    const onPointer = (e: PointerEvent) => {
        const st = editor.state as never as { panX: number; panY: number; zoom: number };
        const rect = opts.container.getBoundingClientRect();
        cursor = { x: Math.round((e.clientX - rect.left - st.panX) / st.zoom), y: Math.round((e.clientY - rect.top - st.panY) / st.zoom) };
    };
    const onLeave = () => { cursor = null; };
    opts.container.addEventListener("pointermove", onPointer);
    opts.container.addEventListener("pointerleave", onLeave);
    const broadcastPresence = () => {
        const st = editor.state as never as { zoom: number; currentPageId: string };
        const c = center();
        const view = { peer: peerId, name: opts.name, color: opts.color, page: st.currentPageId, cursor, cx: Math.round(c.x), cy: Math.round(c.y), zoom: Math.round(st.zoom * 1000) / 1000 };
        const key = JSON.stringify(view);
        const now = Date.now();
        // At most ~4 updates a second, and only when something moved.
        if (key === lastSent || now - lastSentAt < 250) return;
        lastSent = key;
        lastSentAt = now;
        try { room.awareness.setLocalStateField("logiq_view", view); } catch { /* room gone */ }
    };
    const presenceOf = (): PeerPresence[] => {
        const out: PeerPresence[] = [];
        try {
            room.awareness.getStates().forEach((state, client) => {
                if (client === room.awareness.clientID) return;
                const v = (state as { logiq_view?: PeerPresence }).logiq_view;
                if (v && v.peer !== peerId) out.push(v);
            });
        } catch { /* room gone */ }
        return out;
    };
    const applyFollow = () => {
        const target = presenceOf().find((p) => p.peer === following);
        if (!target) return;
        const st = editor.state as never as { panX: number; panY: number; zoom: number; currentPageId: string };
        if (target.page && target.page !== st.currentPageId && editor.graph.getNode(target.page)) { void editor.switchPage(target.page); return; }
        const rect = opts.container.getBoundingClientRect();
        const panX = rect.width / 2 - target.cx * target.zoom;
        const panY = rect.height / 2 - target.cy * target.zoom;
        if (Math.abs(st.zoom - target.zoom) > 0.001 || Math.abs(st.panX - panX) > 1 || Math.abs(st.panY - panY) > 1) {
            st.zoom = target.zoom;
            st.panX = panX;
            st.panY = panY;
            editor.requestRender();
        }
    };
    offs.push(room.onPresenceChange(() => notify()));

    const center = () => {
        const st = editor.state as never as { panX: number; panY: number; zoom: number };
        const rect = opts.container.getBoundingClientRect();
        return { x: (rect.width / 2 - st.panX) / st.zoom, y: (rect.height / 2 - st.panY) / st.zoom };
    };
    // --- Clipboard: layers copied in this tab paste exactly (snapshot); the system clipboard carries Figma-style HTML
    // and plain text so a paste in another tab or app works too. Ctrl+C / X / V use the same code as the menus.
    type Snapshot = Parameters<Editor["pasteSnapshot"]>[0];
    let clip: { snapshot?: Snapshot; html: string } | null = null;
    const copy = async (cut = false) => {
        if (!editor.state.selectedIds.size) return;
        const payload = await editor.prepareCopy();
        clip = { snapshot: payload.snapshot, html: payload.html };
        try {
            if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
                await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([payload.html], { type: "text/html" }), "text/plain": new Blob([payload.plainText], { type: "text/plain" }) })]);
            } else await navigator.clipboard?.writeText(payload.plainText);
        } catch { /* no clipboard permission: the copy still pastes in this tab */ }
        if (cut && canEdit) editor.deleteSelected();
    };
    const pasteFrom = async (html: string | null, text: string | null) => {
        if (!canEdit) return;
        const c = center();
        if (clip?.snapshot && (!html || html === clip.html)) return editor.pasteSnapshot(clip.snapshot, c);
        if (html) { await editor.pasteFromHTML(html, c); return; }
        if (text?.trim()) {
            if (/^\s*<svg[\s>]/i.test(text)) { await editor.pasteSVG(text, c.x, c.y); return; }
            await editor.pasteText(text, c.x, c.y);
        }
    };
    const paste = async () => {
        // Layers copied on this board paste straight away; reading the system clipboard (asks the browser's permission
        // from a menu) only happens when nothing was copied here. Ctrl+V always reads the system clipboard, without a prompt.
        if (clip?.snapshot) return pasteFrom(null, null);
        let html: string | null = null;
        let text: string | null = null;
        try {
            for (const item of await navigator.clipboard.read()) {
                if (item.types.includes("text/html")) html = await (await item.getType("text/html")).text();
                if (item.types.includes("text/plain")) text = await (await item.getType("text/plain")).text();
            }
        } catch { /* clipboard read refused: fall back to what was copied here */ }
        await pasteFrom(html, text);
    };
    // Keyboard copy / cut / paste on the canvas (never inside a text field or while editing text on the canvas).
    const onCanvasKeys = (e: Event) => e.target === document.body || opts.container.contains(e.target as Node);
    const editingText = () => !!(editor.state as never as { editingTextId?: string | null }).editingTextId;
    const onCopy = (e: ClipboardEvent) => { if (!onCanvasKeys(e) || editingText() || !editor.state.selectedIds.size) return; e.preventDefault(); void copy(e.type === "cut"); };
    const onPaste = (e: ClipboardEvent) => {
        if (!onCanvasKeys(e) || editingText()) return;
        e.preventDefault();
        void pasteFrom(e.clipboardData?.getData("text/html") || null, e.clipboardData?.getData("text/plain") || null);
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    const viewState = () => editor.state as never as { showGuides?: boolean; showPixelGrid?: boolean };

    const leave = () => { if (connectionId) void leaveRoom({ id: opts.boardId, connection_id: connectionId, peer_id: peerId }).catch(() => undefined); };
    window.addEventListener("pagehide", leave);
    // Back from the back/forward cache: pagehide left the room, so join again.
    const rejoin = (e: PageTransitionEvent) => { if (e.persisted && connectionId) void join(connectionId); };
    window.addEventListener("pageshow", rejoin);

    return {
        editor,
        setTool: (tool) => editor.setTool(tool as never),
        undo: () => editor.undoAction(),
        redo: () => editor.redoAction(),
        zoomIn: () => editor.zoomToLevel(Math.min(256, (editor.state as never as { zoom: number }).zoom * 1.25)),
        zoomOut: () => editor.zoomToLevel(Math.max(0.02, (editor.state as never as { zoom: number }).zoom / 1.25)),
        zoomToFit: () => editor.zoomToFit(),
        switchPage: (id) => void editor.switchPage(id),
        addPage: (name) => { editor.addPage(name); setTimeout(reportPages, 30); },
        deleteSelected: () => editor.deleteSelected(),
        setStickyColor: (rgb) => editor.setStickyColor([...editor.state.selectedIds], { ...rgb, a: 1 } as never),
        viewportCenter: center,
        selectedIds: () => [...editor.state.selectedIds],
        selectNode: (id) => { editor.select([id]); editor.zoomToSelection(); },
        select: (ids, add) => editor.select(add ? [...new Set([...editor.state.selectedIds, ...ids])] : ids),
        subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
        addMermaid: async (source) => {
            const c = center();
            return editor.pasteMermaid(source, c.x, c.y);
        },
        addStickies: (lines, color, columns = 6) => {
            const c = center();
            const ids: string[] = [];
            const items = lines.map((l) => l.trim()).filter(Boolean);
            const cols = Math.max(1, Math.min(columns, items.length));
            const step = 260;
            const x0 = c.x - ((cols - 1) * step) / 2;
            const y0 = c.y - ((Math.ceil(items.length / cols) - 1) * step) / 2;
            editor.recordEdit({ label: "Add sticky notes" } as never, () => {
                items.forEach((text, i) => {
                    const node = editor.createStickyNote(editor.state.currentPageId, { x: x0 + (i % cols) * step, y: y0 + Math.floor(i / cols) * step });
                    const body = node.childIds.map((cid: string) => editor.graph.getNode(cid)).find((n: { type: string; name: string } | undefined) => n?.type === "TEXT" && n.name !== "Author");
                    if (body) editor.updateNode(body.id, { text } as never);
                    ids.push(node.id);
                });
                editor.setStickyColor(ids, { ...color, a: 1 } as never);
            });
            editor.select(ids);
            return ids;
        },
        present: (ids) => {
            const ok = editor.presentFrames(ids?.length ? ids : []);
            if (ok) {
                (editor.state as never as { canvasView: unknown }).canvasView = { id: "present", scene: () => editor.presentationScene() };
                editor.requestRender();
            }
            return ok;
        },
        presentNext: () => { editor.presentNext(); },
        presentPrevious: () => { editor.presentPrevious(); },
        stopPresenting: () => {
            editor.stopPresenting();
            (editor.state as never as { canvasView: unknown }).canvasView = { id: "edit" };
            editor.requestRender();
        },
        isPresenting: () => !!(editor.state as never as { presentation: unknown }).presentation,
        canvasToScreen: (x, y) => {
            const st = editor.state as never as { panX: number; panY: number; zoom: number };
            return { x: x * st.zoom + st.panX, y: y * st.zoom + st.panY };
        },
        nodeBounds: (id) => {
            if (!editor.graph.getNode(id)) return null;
            try { return editor.graph.getAbsoluteBounds(id); } catch { return null; }
        },
        peerId,
        presence: presenceOf,
        follow: (peer) => { following = peer; },
        refreshRole: () => { if (connectionId) void join(connectionId); },
        menus: () => {
            // The engine's menu model asks edit-only questions (e.g. "can auto-arrange?") that throw on a read-only
            // document (viewers, or before the room is joined): those get no selection actions.
            if (!canEdit || !menuApi) return { canvas: [], app: [] };
            try { return { canvas: menuApi.canvasMenu.value, app: menuApi.appMenu.value as { label: string; items: MenuEntry[] }[] }; } catch { return { canvas: [], app: [] }; }
        },
        command: (id) => commandsApi?.menuItem(id) ?? { label: id, disabled: true },
        runCommand: (id) => commandsApi?.runCommand(id),
        copy,
        paste,
        view: () => ({ guides: viewState().showGuides !== false, pixelGrid: viewState().showPixelGrid !== false }),
        toggleGuides: () => commandsApi?.runCommand("view.toggleGuides"),
        togglePixelGrid: () => { viewState().showPixelGrid = viewState().showPixelGrid === false; editor.requestRepaint(); },
        onCurrentPage: (id) => {
            let n = editor.graph.getNode(id) as { id: string; parentId: string | null } | undefined;
            while (n && n.parentId) { if (n.parentId === editor.state.currentPageId) return true; n = editor.graph.getNode(n.parentId); }
            return false;
        },
        dispose: () => {
            if (disposed) return;
            disposed = true;
            leave();
            window.removeEventListener("pagehide", leave);
            window.removeEventListener("pageshow", rejoin);
            document.removeEventListener("copy", onCopy);
            document.removeEventListener("cut", onCopy);
            document.removeEventListener("paste", onPaste);
            window.clearInterval(poll);
            opts.container.removeEventListener("pointermove", onPointer);
            opts.container.removeEventListener("pointerleave", onLeave);
            listeners.clear();
            offChange();
            for (const off of offs) { try { off(); } catch { /* gone */ } }
            try { room.dispose(); } catch { /* gone */ }
            try { app.unmount(); } catch { /* gone */ }
            try { editor.dispose(); } catch { /* gone */ }
        },
    };
}
