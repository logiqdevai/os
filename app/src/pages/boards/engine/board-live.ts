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
import type { RealtimeSource } from "@/lib/realtime/realtime-client";
import { joinRoom, leaveRoom, sendRoomMessages } from "@/features/boards/services/boards.services";
import type { BoardChangedEvent, RoomJoinResult, RoomMessageEvent, RoomPeer, RoomPeerEvent } from "@/features/boards/interfaces/boards.interfaces";

export type Editor = ReturnType<typeof createEditor>;
export type BoardTool = "SELECT" | "HAND" | "FRAME" | "SECTION" | "RECTANGLE" | "ELLIPSE" | "LINE" | "POLYGON" | "STAR" | "TEXT" | "STICKY" | "SHAPE_WITH_TEXT" | "CONNECTOR" | "PEN" | "PENCIL";
export type BoardLiveStatus = "connecting" | "live" | "offline" | "error";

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
    const Canvas = defineComponent({
        setup() {
            useEditorKeyboard({});
            return () => h(CanvasRoot as never, { onReady: () => editor.zoomToFit() } as never, { default: () => h(CanvasSurface as never, { class: "size-full block", style: "touch-action:none" } as never) });
        },
    });
    const Island = defineComponent({
        setup() {
            provideEditor(editor as never);
            return () => h(Canvas);
        },
    });
    const app: App = createApp(Island);
    app.config.errorHandler = (err) => console.error("[board canvas]", err);
    app.mount(opts.container);

    // Tool / zoom changes come from the reactive editor state.
    let lastTool = "";
    let lastZoom = 0;
    let lastPage = "";
    const poll = window.setInterval(() => {
        const st = editor.state as never as { activeTool: BoardTool; zoom: number; currentPageId: string };
        if (st.activeTool !== lastTool) { lastTool = st.activeTool; opts.onTool?.(st.activeTool); }
        if (Math.abs(st.zoom - lastZoom) > 0.001) { lastZoom = st.zoom; opts.onZoom?.(st.zoom); }
        if (st.currentPageId !== lastPage) { lastPage = st.currentPageId; reportPages(); }
    }, 150);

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
        viewportCenter: () => {
            const st = editor.state as never as { panX: number; panY: number; zoom: number };
            const rect = opts.container.getBoundingClientRect();
            return { x: (rect.width / 2 - st.panX) / st.zoom, y: (rect.height / 2 - st.panY) / st.zoom };
        },
        selectedIds: () => [...editor.state.selectedIds],
        selectNode: (id) => { editor.select([id]); editor.zoomToSelection(); },
        dispose: () => {
            if (disposed) return;
            disposed = true;
            leave();
            window.removeEventListener("pagehide", leave);
            window.removeEventListener("pageshow", rejoin);
            window.clearInterval(poll);
            offChange();
            for (const off of offs) { try { off(); } catch { /* gone */ } }
            try { room.dispose(); } catch { /* gone */ }
            try { app.unmount(); } catch { /* gone */ }
            try { editor.dispose(); } catch { /* gone */ }
        },
    };
}
