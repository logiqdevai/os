import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { BoardSession, HeadlessBoardEngine, describeGraph, serializeGraph } from '../engine/headless-board-engine';
import { addSticky, STICKY_COLORS } from '../engine/board-templates';
import { BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BatchDto, CodeQuery, ConnectorDto, CreateNodeDto, DiagramDto, DocumentQuery, RenderDto, StickiesBulkDto, ToolCall, UpdateNodeDto } from '../dto/boards.dto';
import { memberName, membersById } from '../utils/boards.utils';
import { BoardNodeJson, BoardNodeSummary, CreatePageResult, FindNodesResult, ImportMermaidResult, QueryNodesResult, SerializedGraph, ToolError } from '../engine/board-tool-results';
import { BoardCodeFile, htmlCodeToSvelte, svelteComponentName } from '../utils/board-svelte.utils';

/** Text nodes inside a sticky / shape-with-text: the body (not the author line). */
function bodyText(s: BoardSession, id: string): string | null {
    const node = s.graph.getNode(id);
    if (!node) return null;
    if (node.type === 'TEXT') return node.id;
    const child = (node.childIds as string[] ?? []).map((c) => s.graph.getNode(c)).find((n: any) => n?.type === 'TEXT' && n.name !== 'Author');
    return child?.id ?? null;
}

/**
 * 21 §20–21 — board content through the headless engine: scene JSON, text outline, node search, node CRUD, sticky
 * notes, connectors, diagram-as-code (Mermaid), renders, generated code and the full OpenPencil tool catalog.
 * Reads need VIEWER; writes need EDITOR + `boards.boards.update`. Every write is a CRDT update members see live.
 */
@Injectable()
export class BoardContentService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly engine: HeadlessBoardEngine,
        private readonly audit: AuditService,
    ) { }

    private async viewer(ctx: OrgContext, id: string) {
        const res = await this.access.get(ctx, id);
        if (res.caps.break_glass) {
            // 21 §12: opening the content of a board the admin is not on is audited.
            await this.audit.record(ctx, 'board.break_glass_access', { resource_type: 'board', resource_id: id, metadata: { title: res.board.title } });
        }
        return res;
    }

    private async userName(ctx: OrgContext) {
        if (!ctx.membership_id) return ctx.service_account_id ? 'Service account' : 'API';
        return memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id));
    }

    async document(ctx: OrgContext, id: string, q: DocumentQuery): Promise<SerializedGraph> {
        const { board } = await this.viewer(ctx, id);
        return this.docs.read(board.id, (s) => serializeGraph(s.graph, q));
    }

    async outline(ctx: OrgContext, id: string) {
        const { board } = await this.viewer(ctx, id);
        const desc = await this.docs.read(board.id, (s) => describeGraph(s.graph));
        return { board_id: board.id, title: board.title, kind: board.kind, pages: desc.pages, node_count: desc.node_count, outline: desc.outline };
    }

    async findNodes(ctx: OrgContext, id: string, q: { name?: string; type?: string; text?: string; selector?: string; limit?: number }): Promise<FindNodesResult | QueryNodesResult | { nodes: ReturnType<typeof describeGraph>['entries'] } | ToolError> {
        const { board } = await this.viewer(ctx, id);
        return this.docs.read(board.id, async (s) => {
            if (q.selector) return s.run('query_nodes', { selector: q.selector, ...(q.limit ? { limit: q.limit } : {}) });
            if (q.text) {
                const desc = describeGraph(s.graph);
                const needle = q.text.toLowerCase();
                return { nodes: desc.entries.filter((e) => (e.text ?? '').toLowerCase().includes(needle) || (e.name ?? '').toLowerCase().includes(needle)).slice(0, q.limit ?? 50) };
            }
            return s.run('find_nodes', { ...(q.name ? { name: q.name } : {}), ...(q.type ? { type: q.type } : {}), ...(q.limit ? { limit: q.limit } : {}) });
        });
    }

    tools() {
        return this.engine.toolCatalog();
    }

    /** Run one OpenPencil tool: read tools as VIEWER, mutating tools as EDITOR. */
    async runTool(ctx: OrgContext, id: string, call: ToolCall) {
        const mutates = await this.engine.toolMutates(call.tool);
        if (mutates === null) throw new NotFoundException({ message: `Unknown or unavailable tool ${call.tool}`, code: 'board_tool_unknown' });
        if (!mutates) {
            const { board } = await this.viewer(ctx, id);
            return { result: await this.docs.read(board.id, (s) => s.run(call.tool, call.args)) };
        }
        const { board, caps } = await this.access.get(ctx, id);
        const userName = await this.userName(ctx);
        return { result: await this.docs.edit(ctx, board, caps, (s) => s.run(call.tool, call.args), { userName }) };
    }

    /** Several tool calls as one atomic edit: all apply or none (21 §20 POST …/nodes/batch). */
    async batch(ctx: OrgContext, id: string, dto: BatchDto) {
        const { board, caps } = await this.access.get(ctx, id);
        for (const c of dto.calls) {
            if ((await this.engine.toolMutates(c.tool)) === null) throw new NotFoundException({ message: `Unknown or unavailable tool ${c.tool}`, code: 'board_tool_unknown' });
        }
        const userName = await this.userName(ctx);
        const results = await this.docs.edit(ctx, board, caps, async (s) => {
            const out: unknown[] = [];
            for (const c of dto.calls) out.push(await s.run(c.tool, c.args));
            return out;
        }, { userName });
        return { results };
    }

    private async fill(s: BoardSession, nodeId: string, color?: string) {
        if (color && /^#?[0-9a-f]{3,8}$/i.test(color)) await s.run('set_fill', { id: nodeId, color: color.startsWith('#') ? color : `#${color}` });
    }

    async createNode(ctx: OrgContext, id: string, dto: CreateNodeDto): Promise<BoardNodeSummary | { id: string; type: 'STICKY' }> {
        const { board, caps } = await this.access.get(ctx, id);
        const userName = await this.userName(ctx);
        return this.docs.edit(ctx, board, caps, async (s) => {
            const pageId = dto.page ?? s.graph.getPages()[0]?.id;
            if (dto.type === 'STICKY') {
                const parent = dto.parent_id ?? pageId;
                const stickyId = await addSticky(s, parent, dto.x + 120, dto.y + 120, dto.text ?? '', dto.color ?? 'yellow');
                if (dto.name) s.graph.updateNode(stickyId, { name: dto.name });
                return { id: stickyId, type: 'STICKY' };
            }
            if (!dto.parent_id && dto.page && dto.page !== s.editor.state.currentPageId) await s.editor.switchPage(dto.page);
            const created = await s.run('create_shape', {
                type: dto.type, x: dto.x, y: dto.y,
                ...(dto.width ? { width: dto.width } : dto.type === 'TEXT' ? {} : { width: 200 }),
                ...(dto.height ? { height: dto.height } : dto.type === 'TEXT' ? {} : { height: 120 }),
                ...(dto.name ? { name: dto.name } : {}),
                ...(dto.parent_id ? { parent_id: dto.parent_id } : {}),
            });
            if (dto.text !== undefined && dto.type === 'TEXT') await s.run('set_text', { id: created.id, text: dto.text });
            await this.fill(s, created.id, dto.color);
            return created;
        }, { userName });
    }

    async updateNode(ctx: OrgContext, id: string, nodeId: string, dto: UpdateNodeDto): Promise<BoardNodeJson> {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.edit(ctx, board, caps, async (s) => {
            const node = s.graph.getNode(nodeId);
            if (!node) throw new Error(`Node not found: ${nodeId}`);
            const { text, color, ...rest } = dto;
            const fields = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
            if (Object.keys(fields).length) await s.run('update_node', { id: nodeId, ...fields });
            if (text !== undefined) {
                const target = bodyText(s, nodeId);
                if (!target) throw new Error('This node has no text');
                await s.run('set_text', { id: target, text });
            }
            if (color) {
                if (node.type === 'STICKY') s.editor.setStickyColor([nodeId], { ...(STICKY_COLORS[color] ?? STICKY_COLORS.yellow), a: 1 });
                else await this.fill(s, nodeId, color);
            }
            return s.run('get_node', { id: nodeId, depth: 1 });
        });
    }

    async deleteNode(ctx: OrgContext, id: string, nodeId: string) {
        const { board, caps } = await this.access.get(ctx, id);
        await this.docs.edit(ctx, board, caps, (s) => s.run('delete_nodes', { ids: [nodeId] }));
        return { id: nodeId, deleted: true };
    }

    async stickiesBulk(ctx: OrgContext, id: string, dto: StickiesBulkDto) {
        const items = dto.items ?? (dto.lines ?? '').split(/\r?\n|;/).map((l) => l.split(',')[0].trim()).filter(Boolean).map((text) => ({ text, color: undefined as string | undefined }));
        if (!items.length) throw new BadRequestException({ message: 'Nothing to add: pass items or lines', code: 'board_stickies_empty' });
        if (items.length > 200) throw new BadRequestException({ message: 'At most 200 sticky notes at once', code: 'board_stickies_too_many' });
        const { board, caps } = await this.access.get(ctx, id);
        const userName = await this.userName(ctx);
        return this.docs.edit(ctx, board, caps, async (s) => {
            const pageId = s.graph.getPages()[0]?.id;
            const parent = dto.parent_id ?? pageId;
            // Default position: right of everything on the page.
            let x0 = dto.x;
            let y0 = dto.y ?? 0;
            if (x0 === undefined) {
                const page = s.graph.getNode(parent);
                let maxX = 0;
                for (const c of (page?.childIds as string[]) ?? []) { const n = s.graph.getNode(c); if (n) maxX = Math.max(maxX, n.x + n.width); }
                x0 = maxX + 200;
                if (!page?.childIds?.length) { x0 = 0; y0 = 0; }
            }
            const ids: string[] = [];
            for (let i = 0; i < items.length; i++) {
                const col = i % dto.columns;
                const row = Math.floor(i / dto.columns);
                ids.push(await addSticky(s, parent, x0 + 120 + col * 260, y0 + 120 + row * 260, items[i].text, items[i].color ?? dto.color));
            }
            return { ids, count: ids.length };
        }, { userName });
    }

    async connector(ctx: OrgContext, id: string, dto: ConnectorDto): Promise<BoardNodeSummary> {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.edit(ctx, board, caps, (s) => s.run('create_connector', { start: { id: dto.from_id }, end: { id: dto.to_id }, ...(dto.label ? { label: dto.label } : {}) }));
    }

    /** Diagram-as-code (21 §6): a Mermaid flowchart becomes real shapes and connectors laid out without overlaps. */
    async diagram(ctx: OrgContext, id: string, dto: DiagramDto): Promise<ImportMermaidResult> {
        const { board, caps } = await this.access.get(ctx, id);
        const userName = await this.userName(ctx);
        try {
            return await this.docs.edit(ctx, board, caps, (s) => s.run('import_mermaid', {
                mermaid: dto.source,
                ...(dto.x !== undefined ? { x: dto.x } : {}), ...(dto.y !== undefined ? { y: dto.y } : {}),
                ...(dto.parent_id ? { parent_id: dto.parent_id } : {}),
            }), { userName });
        } catch (error) {
            // The layout engine's own messages (org.eclipse.elk…) mean nothing to people: say what to change.
            if (error instanceof BadRequestException && /elk|hierarchy/i.test(error.message)) {
                throw new BadRequestException({ message: 'This Mermaid diagram could not be laid out. Subgraphs are not supported yet: remove "subgraph … end" blocks and try again.', code: 'board_diagram_layout_failed' });
            }
            throw error;
        }
    }

    /** SVG render of a node / page (21 §20 POST /render, MCP boards_frame_render). */
    async render(ctx: OrgContext, id: string, dto: RenderDto) {
        const { board } = await this.viewer(ctx, id);
        const state = await this.docs.loadState(board.id);
        try {
            return { format: 'svg', svg: await this.engine.exportSvg(state, { page: dto.page, node: dto.node }) };
        } catch (error) {
            throw new BadRequestException({ message: (error as Error).message, code: 'board_render_failed' });
        }
    }

    /** CSS / Tailwind / JSX for a node (21 §7 inspect; needs export). */
    async code(ctx: OrgContext, id: string, q: CodeQuery) {
        const { board, caps } = await this.viewer(ctx, id);
        if (!caps.can_export) throw new ForbiddenException({ message: 'Exporting code needs boards.boards.export', code: 'board_export_forbidden' });
        // The engine generates React, Vue and HTML; a Svelte component is built from the HTML export.
        const framework = q.framework === 'vue' ? 'vue' : q.framework === 'html' || q.framework === 'svelte' ? 'html' : 'react';
        const styling = q.framework === 'tailwind' ? 'tailwind' : 'css';
        return this.docs.read(board.id, async (s) => {
            const [exported, jsx] = await Promise.all([
                s.run('export_code', { ids: [q.node], framework, styling }).catch((e: Error) => ({ error: e.message })),
                s.run('get_jsx', { id: q.node }).catch(() => null),
            ]);
            let code = exported as { files?: BoardCodeFile[]; error?: string };
            if (q.framework === 'svelte' && code.files) {
                try {
                    code = { files: htmlCodeToSvelte(code.files, svelteComponentName((s.graph.getNode(q.node) as { name?: string } | undefined)?.name)) };
                } catch (e) {
                    code = { error: (e as Error).message };
                }
            }
            return { node: q.node, framework: q.framework, code, jsx };
        });
    }

    async createPage(ctx: OrgContext, id: string, name: string): Promise<CreatePageResult> {
        const { board, caps } = await this.access.get(ctx, id);
        const page = await this.docs.edit(ctx, board, caps, (s) => s.run('create_page', { name }));
        this.docs.scheduleIndex(board.id, 300);
        return page;
    }

    async pages(ctx: OrgContext, id: string) {
        const { board } = await this.viewer(ctx, id);
        return this.prisma.boardPage.findMany({ where: { board_id: board.id }, orderBy: { sort_order: 'asc' }, select: { page_key: true, name: true, sort_order: true } });
    }
}
