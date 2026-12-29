import { Injectable, Logger } from '@nestjs/common';
import * as Y from 'yjs';

/**
 * 21 §3 — HeadlessBoardEngine: the only place in the API that touches `@open-pencil/*`. It runs OpenPencil's editor,
 * scene graph, collab room and tool catalog in Node, so REST / MCP / automation edits, `.fig` import / export, SVG
 * renders and outlines never need a browser.
 *
 * A board's content is one Yjs document in the shape `@open-pencil/collab` defines. A session loads a stored state
 * into a headless editor through an in-process room transport (this server is the room's relay peer), runs the
 * caller's edits with the editor or OpenPencil tools, and returns the Yjs update the edits produced. The caller
 * persists the update and broadcasts it to the board's live room, so everyone sees the change immediately.
 *
 * The packages are ESM-only; the API is CommonJS, so they are loaded with a real dynamic `import()`.
 */

// eslint-disable-next-line @typescript-eslint/no-implied-eval
const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<any>;

/** Pinned engine version written on boards (21 §29.7: exact versions). */
export const ENGINE_VERSION = 'open-pencil@0.19.0';

interface EngineModules {
    core: any;
    figmaApi: any;
    tools: any;
    sceneGraph: any;
    collab: any;
    fig: any;
    io: any;
}

/** OpenPencil tool names the boards API exposes. Read tools need VIEWER, the others EDITOR (21 §20–21). */
export interface BoardToolInfo {
    name: string;
    description: string;
    mutates: boolean;
    input_schema: unknown;
}

export interface BoardSession {
    /** OpenPencil editor (headless). */
    editor: any;
    /** Run one OpenPencil tool by name with validated args. */
    run(name: string, args?: Record<string, unknown>): Promise<any>;
    /** The graph of the session (pages, nodes). */
    readonly graph: any;
}

/** Tools never offered over the API: they need a browser, the network, an AI model or the open editor's view. */
const BLOCKED_TOOLS = new Set([
    'search_stock_photos', 'place_stock_photos', 'generate_image', 'generate_vector', 'search_web', 'import_web_page',
    'eval', 'zoom_to_fit', 'set_selection', 'get_selection', 'switch_page', 'get_viewport', 'set_viewport', 'diff_pixels',
    'export_image', 'export_pdf', 'render', 'insert_library_component', 'list_libraries', 'search_icons', 'insert_icon', 'get_icons',
]);

/** Rough cap for one session's work (a tool that loops forever must not hang a request). */
const SESSION_TIMEOUT_MS = 60_000;

function roomEditor(editor: any) {
    return {
        get graph() { return editor.graph; },
        isReadOnly: () => false,
        onEditorEvent: editor.onEditorEvent,
        requestRender: () => undefined,
        refreshVariables: (scope: unknown) => editor.refreshVariables(scope),
        refreshDocumentSettings: () => editor.refreshDocumentSettings(),
        adoptChanges: (apply: () => void) => apply(),
        get currentPageId() { return editor.state.currentPageId; },
        switchPage: (pageId: string) => editor.switchPage(pageId),
        get documentName() { return editor.state.documentName; },
        setDocumentName: (name: string) => { editor.state.documentName = name; },
        onDocumentRenamed: () => () => undefined,
    };
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
export class HeadlessBoardEngine {
    private readonly logger = new Logger(HeadlessBoardEngine.name);
    private modules: Promise<EngineModules> | null = null;

    /** Loads the engine once per process (lazily: the rest of the API never pays for it). */
    load(): Promise<EngineModules> {
        if (!this.modules) {
            this.modules = (async () => {
                const [core, figmaApi, tools, sceneGraph, collab, fig, io] = await Promise.all([
                    importEsm('@open-pencil/core'),
                    importEsm('@open-pencil/core/figma-api'),
                    importEsm('@open-pencil/core/tools'),
                    importEsm('@open-pencil/scene-graph'),
                    importEsm('@open-pencil/collab'),
                    importEsm('@open-pencil/core/io/formats/fig'),
                    importEsm('@open-pencil/core/io'),
                ]);
                return { core, figmaApi, tools, sceneGraph, collab, fig, io };
            })();
            this.modules.catch((error: Error) => {
                this.logger.error(`board engine failed to load: ${error.message}`);
                this.modules = null;
            });
        }
        return this.modules;
    }

    /** An empty Yjs state (a document no room has written yet). */
    emptyState(): Uint8Array {
        return Y.encodeStateAsUpdateV2(new Y.Doc());
    }

    /** State vector of a V2 state (what a peer holding it has seen). */
    stateVector(state: Uint8Array): Uint8Array {
        return Y.encodeStateVectorFromUpdateV2(state);
    }

    /** Merge stored updates (snapshot first) into one V2 update. */
    merge(updates: Uint8Array[]): Uint8Array {
        if (updates.length === 0) return this.emptyState();
        if (updates.length === 1) return updates[0];
        return Y.mergeUpdatesV2(updates);
    }

    /** The part of `state` a peer with `stateVector` is missing, deflated as the room protocol expects (sync reply). */
    async syncReply(state: Uint8Array, stateVector: Uint8Array): Promise<Uint8Array> {
        const { collab } = await this.load();
        return collab.encodeSyncReplyFromUpdate(state, stateVector);
    }

    /** Whether an update is a well-formed Yjs V2 update (21 §24: malformed updates are rejected). */
    isValidUpdate(update: Uint8Array): boolean {
        try {
            Y.decodeUpdateV2(update);
            return true;
        } catch {
            return false;
        }
    }

    /** Tool catalog offered to API / MCP callers. */
    async toolCatalog(): Promise<BoardToolInfo[]> {
        const { tools } = await this.load();
        return (tools.ALL_TOOLS as any[])
            .filter((t) => !BLOCKED_TOOLS.has(t.name) && tools.isToolExposed(t, 'mcp'))
            .map((t) => {
                let schema: unknown = null;
                try { schema = tools.toolJSONSchema(tools.toolInputFor(t, 'mcp'), { errorMode: 'ignore' }); } catch { schema = null; }
                return { name: t.name, description: t.description, mutates: tools.toolChangesDocument(t), input_schema: schema };
            });
    }

    async toolMutates(name: string): Promise<boolean | null> {
        const { tools } = await this.load();
        const def = (tools.ALL_TOOLS as any[]).find((t) => t.name === name);
        if (!def || BLOCKED_TOOLS.has(name)) return null;
        return tools.toolChangesDocument(def);
    }

    /**
     * Opens `state` in a headless editor, runs `work`, and returns its result plus the Yjs update the edits made
     * (null when nothing changed). `state` null = a new document: the session writes a fresh document (one page).
     */
    async session<T>(state: Uint8Array | null, work: (session: BoardSession) => Promise<T> | T, opts: { graph?: any; userName?: string } = {}): Promise<{ result: T; update: Uint8Array | null }> {
        const m = await this.load();
        const graph = opts.graph ?? new m.sceneGraph.SceneGraph();
        const firstPage = graph.getPages()[0];
        const editorState = m.core.createDefaultEditorState(firstPage?.id ?? graph.rootId);
        const editor = m.core.createEditor({ graph, state: editorState, ...(opts.userName ? { getUserName: () => opts.userName } : {}) });
        const updates: Uint8Array[] = [];
        const stored = state ?? this.emptyState();
        let join: ((peer: string) => void) | null = null;
        const registry = m.collab.createActionRegistry((namespace: string, data: Uint8Array) => {
            if (namespace === m.collab.COLLAB_ACTIONS.syncStep1) {
                const reply = m.collab.encodeSyncReplyFromUpdate(stored, data);
                queueMicrotask(() => registry.deliver(m.collab.COLLAB_ACTIONS.syncReply, reply, m.collab.RELAY_SERVER_PEER));
            } else if (namespace === m.collab.COLLAB_ACTIONS.yjsUpdate) {
                updates.push(data);
            }
        });
        const transport = {
            makeAction: registry.makeAction,
            onPeerJoin: (handler: (peer: string) => void) => { join = handler; },
            onPeerLeave: () => undefined,
            signalingConnected: () => true,
            discoveryMs: 0,
            media: null,
            leave: async () => undefined,
        };
        const room = m.collab.openCollabRoom({
            roomId: 'headless', editor: roomEditor(editor), joinRoom: () => transport, presence: false,
            holdsDocument: !state || !!opts.graph,
            report: (message: string, error: unknown) => this.logger.warn(`collab: ${message}: ${(error as Error)?.message ?? error}`),
        });
        try {
            join?.(m.collab.RELAY_SERVER_PEER);
            // The sync reply is delivered on a microtask; give the room a few turns to apply it.
            for (let i = 0; i < 20 && !room.hasDocument(); i++) await tick(2);
            if (!state || opts.graph) {
                if (!room.roomHasDocument()) room.shareDocument();
            }
            const session: BoardSession = {
                editor,
                get graph() { return editor.graph; },
                run: async (name, args = {}) => {
                    if (BLOCKED_TOOLS.has(name)) throw new Error(`Tool ${name} is not available on the server`);
                    const def = (m.tools.ALL_TOOLS as any[]).find((t) => t.name === name);
                    if (!def) throw new Error(`Unknown tool ${name}`);
                    const figma = new m.figmaApi.FigmaAPI(editor.graph);
                    const parsed = m.tools.parseToolArgs(name, m.tools.toolInputFor(def, 'mcp'), args);
                    await def.loadFonts(figma, parsed);
                    const result = await def.execute(figma, parsed);
                    if (result && typeof result === 'object' && 'error' in (result as object) && Object.keys(result as object).length === 1) {
                        throw new Error(String((result as { error: unknown }).error));
                    }
                    return result;
                },
            };
            const result = await Promise.race([
                Promise.resolve(work(session)),
                tick(SESSION_TIMEOUT_MS).then(() => { throw new Error('Board engine timed out'); }),
            ]);
            // Local edits flush on a microtask; let them reach the room.
            await tick(5);
            return { result, update: updates.length ? this.merge(updates) : null };
        } finally {
            try { room.dispose(); } catch { /* already gone */ }
            try { editor.dispose?.(); } catch { /* ignore */ }
        }
    }

    /** A fresh document with one page named `pageName`, optionally seeded by `seed`. Returns the full state. */
    async createDocument(opts: { pageName?: string; seed?: (session: BoardSession) => Promise<void> | void; userName?: string } = {}): Promise<Uint8Array> {
        const { update } = await this.session(null, async (s) => {
            const page = s.graph.getPages()[0];
            if (page && opts.pageName) s.graph.updateNode(page.id, { name: opts.pageName });
            if (opts.seed) await opts.seed(s);
        }, { userName: opts.userName });
        return this.merge([this.emptyState(), update ?? this.emptyState()]);
    }

    /** Pages, frames and text of a document (21 §20 outline; also the derived search index and page mirror). */
    async describe(state: Uint8Array): Promise<DocumentDescription> {
        const { result } = await this.session(state, (s) => describeGraph(s.graph));
        return result;
    }

    /** Scene as JSON: one page (or the whole document) to `depth` levels, or one node's subtree. */
    async document(state: Uint8Array, opts: { page?: string; node?: string; depth?: number }): Promise<unknown> {
        const { result } = await this.session(state, (s) => serializeGraph(s.graph, opts));
        return result;
    }

    /** Figma `.fig` bytes of the document (21 §8). */
    async exportFig(state: Uint8Array): Promise<Uint8Array> {
        const { fig } = await this.load();
        const { result } = await this.session(state, async (s) => fig.exportFigFile(s.graph));
        return result as Uint8Array;
    }

    /** SVG of a node, a page (default: the first) or the whole document's first page. */
    async exportSvg(state: Uint8Array, opts: { page?: string; node?: string } = {}): Promise<string> {
        const { io } = await this.load();
        const { result } = await this.session(state, async (s) => {
            const registry = new io.IORegistry(io.BUILTIN_IO_FORMATS);
            const pageId = opts.page ?? s.graph.getPages()[0]?.id;
            const target = opts.node ? { scope: 'node', nodeId: opts.node } : { scope: 'page', pageId };
            const out = await registry.exportContent('svg', { graph: s.graph, target }, {});
            const data = out?.data ?? out;
            return typeof data === 'string' ? data : new TextDecoder().decode(data as Uint8Array);
        });
        return result as string;
    }

    /** Parse a `.fig` file into a new document state; returns the state and a short fidelity report. */
    async importFig(bytes: Uint8Array): Promise<{ state: Uint8Array; report: Record<string, unknown> }> {
        const { fig } = await this.load();
        const graph = await fig.parseFigFile(bytes);
        try { await fig.populateAllFigPages?.(graph); } catch { /* pages already loaded */ }
        const { result, update } = await this.session(null, (s) => describeGraph(s.graph), { graph });
        return {
            state: this.merge([this.emptyState(), update ?? this.emptyState()]),
            report: { pages: result.pages.length, nodes: result.node_count, source_format: 'fig' },
        };
    }

    /** Parse an SVG into a new document state (vectors). */
    async importSvg(svg: string): Promise<Uint8Array> {
        return this.createDocument({ seed: async (s) => { await s.run('import_svg', { svg, x: 0, y: 0 }); } });
    }
}

export interface DocumentDescription {
    pages: { id: string; name: string; index: number; frames: { id: string; name: string; type: string; width: number; height: number }[] }[];
    entries: { page_key: string; node_id: string; node_type: string; name: string | null; text: string | null }[];
    node_count: number;
    outline: string;
}

const CONTAINER_TYPES = new Set(['FRAME', 'SECTION', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'GROUP']);

function nodeText(node: any): string | null {
    if (typeof node?.text === 'string' && node.text.trim()) return node.text;
    if (typeof node?.characters === 'string' && node.characters.trim()) return node.characters;
    return null;
}

/** Walk the graph once: pages, top-level frames, searchable entries and a compact text outline. */
export function describeGraph(graph: any): DocumentDescription {
    const pages: DocumentDescription['pages'] = [];
    const entries: DocumentDescription['entries'] = [];
    const lines: string[] = [];
    let count = 0;
    graph.getPages().forEach((page: any, index: number) => {
        const frames: DocumentDescription['pages'][number]['frames'] = [];
        lines.push(`# Page: ${page.name} (${page.id})`);
        const walk = (id: string, depth: number) => {
            const node = graph.getNode(id);
            if (!node) return;
            count++;
            const text = nodeText(node);
            if (depth === 0 && CONTAINER_TYPES.has(node.type)) {
                frames.push({ id: node.id, name: node.name, type: node.type, width: Math.round(node.width), height: Math.round(node.height) });
            }
            const named = node.name && !/^(Rectangle|Ellipse|Line|Vector|Group|Text|Connector line|Polygon|Star)( \d+)?$/.test(node.name);
            if (text || named || CONTAINER_TYPES.has(node.type)) {
                entries.push({ page_key: page.id, node_id: node.id, node_type: node.type, name: node.name ?? null, text: text ? text.slice(0, 2000) : null });
            }
            if (depth < 6 && (text || CONTAINER_TYPES.has(node.type) || node.type === 'STICKY' || node.type === 'SHAPE_WITH_TEXT')) {
                const label = text && text !== node.name ? `${node.name}: "${text.slice(0, 200)}"` : node.name;
                lines.push(`${'  '.repeat(depth + 1)}- ${node.type} ${label} (${node.id})`);
            }
            for (const child of node.childIds ?? []) walk(child, depth + 1);
        };
        for (const child of page.childIds ?? []) walk(child, 0);
        pages.push({ id: page.id, name: page.name, index, frames });
    });
    return { pages, entries, node_count: count, outline: lines.join('\n') };
}

const NODE_FIELDS = [
    'id', 'type', 'name', 'x', 'y', 'width', 'height', 'rotation', 'opacity', 'visible', 'locked', 'fills', 'strokes', 'strokeWeight',
    'cornerRadius', 'effects', 'layoutMode', 'itemSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'primaryAxisAlignItems', 'counterAxisAlignItems', 'fontSize', 'fontName', 'textAlignHorizontal', 'text', 'componentId',
];

/** Plain JSON of a subtree (Figma-shaped fields), `depth` levels deep. */
export function serializeGraph(graph: any, opts: { page?: string; node?: string; depth?: number }) {
    const depth = Math.min(Math.max(opts.depth ?? 3, 0), 12);
    const ser = (id: string, level: number): unknown => {
        const node = graph.getNode(id);
        if (!node) return null;
        const out: Record<string, unknown> = {};
        for (const f of NODE_FIELDS) if (node[f] !== undefined && node[f] !== null) out[f] = node[f];
        const children: string[] = node.childIds ?? [];
        if (children.length) out.children = level < depth ? children.map((c) => ser(c, level + 1)) : { count: children.length };
        return out;
    };
    if (opts.node) return ser(opts.node, 0);
    const pages = graph.getPages().filter((p: any) => !opts.page || p.id === opts.page);
    return { pages: pages.map((p: any) => ({ id: p.id, name: p.name, children: (p.childIds ?? []).map((c: string) => ser(c, 1)) })) };
}
