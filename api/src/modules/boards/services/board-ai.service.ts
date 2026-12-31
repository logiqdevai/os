import { AiCallTrack } from '@/integrations/ai/ai-usage-tracking';
import { BadGatewayException, BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AI_KEY_UNREADABLE_MESSAGE, OrgAiService, OrgAiUnavailableReason } from '@/integrations/ai/services/org-ai.service';
import { generateOrgAiObject } from '@/integrations/ai/utils/org-ai-structured.utils';
import { BoardSession, describeGraph, HeadlessBoardEngine } from '../engine/headless-board-engine';
import { addSticky } from '../engine/board-templates';
import { BOARD_PERMS, BoardsAccessService, BoardWithAccess } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { memberName, membersById } from '../utils/boards.utils';
import { AiAskDto, AiGenerateDto, AiLintDto, AiLintFixDto, AiSummarizeDto } from '../dto/board-ai.dto';
import { jsxFromTree, parseDesignJsx } from '../utils/board-ai-jsx.utils';
import type { LintFixResult } from '../engine/board-tool-results';

/** Name prefix of every root layer AI adds (21 §14: "AI-generated" until a person edits or renames it). */
export const AI_PREFIX = 'AI · ';
const NOT_CONNECTED = 'No AI provider is connected. Connect OpenAI or Anthropic in Admin → Integrations.';
/** Most text of a board sent to the model (outline / sticky notes). */
const MAX_BOARD_TEXT = 40_000;
const STICKY_COLORS = ['yellow', 'blue', 'green', 'pink', 'orange', 'purple', 'gray'] as const;

/** Totals of one board AI action; `track` names its AI feature, person and board (AiUsageEvent). */
type Usage = { model: string | null; input_tokens: number; output_tokens: number; cost: number | null; attempts: number; track: AiCallTrack };

const StickiesOut = z.object({
    title: z.string().min(1).max(120).describe('Short topic of the brainstorm'),
    ideas: z.array(z.object({ text: z.string().min(1).max(300), color: z.enum(STICKY_COLORS).optional() })).min(1).max(40),
});
const SummaryOut = z.object({
    summary: z.string().min(1).max(4000).describe('Overall summary, 3-6 sentences'),
    themes: z.array(z.object({
        title: z.string().min(1).max(120).describe('Theme title'),
        sticky_ids: z.array(z.string()).max(400).describe('Ids of the notes in this theme, copied from the input'),
        summary: z.string().min(1).max(1500).describe('One paragraph about this theme'),
    })).max(15).describe('2-8 theme objects'),
    proposed_tasks: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(1500) })).max(15),
});

const DIAGRAM_SYSTEM = [
    'You draw diagrams for a collaborative whiteboard. The board imports ONLY Mermaid flowchart syntax and lays it out automatically.',
    'Rules:',
    '- Start with "flowchart LR" or "flowchart TD". Never write erDiagram, sequenceDiagram, classDiagram, stateDiagram or any other diagram type: express them as a flowchart (see below).',
    '- NEVER use "subgraph … end" blocks: they are not supported. Show grouping with node labels, shapes or classDef colours instead.',
    '- Node ids are short alphanumeric words (no spaces). Put every label in double quotes: A["Place order"]. Do not use HTML or markdown in labels; keep labels under 60 characters.',
    '- Shapes: A["Step"] rectangle, B("Rounded"), C{"Decision?"}, D[("Database")], E(("Start")), F[/"Input"/]. Edges: A --> B, A -->|"label"| B (no spaces between | and the quotes), A -.-> B (async / optional), A ==> B (main path).',
    '- classDef / class / style lines are allowed for colours (hex colours only). At most 40 nodes; prefer clarity over completeness.',
    'Diagram kinds as flowcharts:',
    '- ER / data model (from a Prisma or SQL schema): one rectangle per table, label "Table: key fields" (e.g. "Order: id, customer_id, total"), one edge per relation labelled with the cardinality ("1..*", "1..1").',
    '- Sequence: one node per participant, edges labelled with numbered steps ("1. POST /login", "2. token"), flowchart LR.',
    '- Class: one node per class with its key members in the label, edges "extends" / "uses".',
    '- State machine: rounded nodes per state, (("Start")) and (("End")) circles, edges labelled with the event.',
    '- Architecture (from docker-compose, Terraform, a spec): services as rectangles, databases as [( )], queues and external systems as rounded nodes, edges for depends_on / calls, labelled with protocol or port when known.',
    'Use only facts from the request and material; do not invent components the material does not mention, except obvious ones (user, browser).',
    'Answer in exactly this format and nothing else:',
    'Title: <short diagram title>',
    '```mermaid',
    'flowchart LR',
    '  …',
    '```',
].join('\n');

const WIREFRAME_SYSTEM = [
    'You design UI wireframes on a design board (an open-source Figma-like editor). Write ONE screen (or a few side by side) as design JSX, which the board turns into real, editable frames and text.',
    'This is NOT React and NOT HTML. Only these elements: Frame, Text, Rectangle, Ellipse, Line, Group. Write no JavaScript: no {expressions} except plain literals, no .map(), no variables, no imports, no comments, no components, no icons or images.',
    'Attribute values are string literals ("…") or literal numbers / booleans in braces ({16}, {true}). Never use objects or arrays as values.',
    'Layout (auto-layout like Figma / flexbox):',
    '- flex="row" or flex="col" turns on auto-layout. gap={12} spacing; p, px, py, pt, pr, pb, pl padding. justify="start|center|end|between" on the main axis; items="start|center|end|stretch" on the cross axis.',
    '- w and h: pixels ({390}), "hug" (fit content) or "fill" (take the remaining space in an auto-layout parent). grow={1} shares remaining space. wrap={true} wraps a row.',
    '- Use auto-layout everywhere; avoid x/y positions. Give the root frame a fixed width (390 for mobile, 1440 for desktop, 768 for tablet) and h="hug" or a fixed viewport height (844 mobile, 900 desktop).',
    'Paint and text:',
    '- bg="#FFFFFF" fill, stroke="#E5E7EB" with strokeWidth={1}, rounded={8} corner radius, opacity={0.6}, shadow="0 4 12 #0000001A".',
    '- Text content goes inside <Text>…</Text>. Text attributes: size={16}, weight="bold" (or 400/500/600/700 as numbers), color="#111827", textAlign="left|center|right", lineHeight={24}. For wrapping paragraphs use w="fill".',
    'Style: a clean, realistic wireframe — real labels and sample content (no lorem ipsum), clear hierarchy, 4/8 px spacing scale, neutral greys (#111827 text, #6B7280 secondary, #E5E7EB borders, #F9FAFB surfaces) and ONE accent colour for primary actions. Draw icons as small Rectangle / Ellipse placeholders.',
    'Name every Frame for its role (name="Header", name="Primary button", name="Product card"). The root frame is named after the screen.',
    'Example:',
    '<Frame name="Sign in" w={390} h={844} bg="#FFFFFF" flex="col" gap={16} p={24}>',
    '  <Text size={28} weight="bold" color="#111827">Sign in</Text>',
    '  <Frame name="Email field" w="fill" h={48} bg="#F9FAFB" stroke="#E5E7EB" strokeWidth={1} rounded={8} px={12} flex="row" items="center"><Text color="#6B7280">you@company.com</Text></Frame>',
    '  <Frame name="Primary button" w="fill" h={48} bg="#2563EB" rounded={8} flex="row" justify="center" items="center"><Text color="#FFFFFF" weight="bold">Continue</Text></Frame>',
    '</Frame>',
    'Answer in exactly this format and nothing else:',
    'Title: <short screen name>',
    '```jsx',
    '<Frame …>…</Frame>',
    '```',
].join('\n');

const STICKIES_SYSTEM = [
    'You run brainstorms on a whiteboard. Write distinct, concrete ideas as sticky notes: each a short phrase or sentence (under 140 characters), no numbering, no duplicates.',
    'Optionally colour-code related ideas with the same colour (yellow, blue, green, pink, orange, purple, gray).',
].join('\n');

const SUMMARY_SYSTEM = [
    'You summarize a collaborative whiteboard (sticky notes and text from a workshop, retrospective or brainstorm).',
    'Cluster the notes into 2–8 themes. Each theme has a short title, the ids of its notes (only ids from the input) and a one-paragraph summary.',
    'Then write an overall summary (3–6 sentences) and propose up to 8 concrete follow-up tasks (title and a short description) a team could act on. Proposed tasks are suggestions for a human to confirm.',
    'Use only what the notes say; do not invent facts. Write in the language of the notes.',
].join('\n');

const ASK_SYSTEM = [
    'You answer questions about a collaborative board (whiteboard, diagram or design file). You get its outline: pages, frames, sections, sticky notes, shapes and text with their node ids.',
    'Answer only from the outline. If the board does not contain the answer, say so. Be concise; use short paragraphs or "- " bullets. When you refer to something on the board, name it (and its node id in parentheses when useful).',
].join('\n');

/**
 * 21 §14 — AI on boards, on the organization's own AI key (BYOK, Product Specification §6) through the shared AI layer
 * (`generateOrgAiObject` / `OrgAiService`: default connection, monthly spend limit, usage recording). Results are added
 * as ordinary, editable, undoable nodes through the headless engine (members see them live), named "AI · …". Nothing
 * changes sharing. Generate / summary-on-board / lint fixes need EDITOR + `boards.ai.use`; ask, summary (returned only)
 * and lint need VIEWER + `boards.ai.use`. Lint and lint fixes run in the engine and need no AI key.
 */
@Injectable()
export class BoardAiService {
    private readonly logger = new Logger(BoardAiService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly engine: HeadlessBoardEngine,
        private readonly audit: AuditService,
        private readonly ai: OrgAiService,
    ) { }

    // --- Access --------------------------------------------------------------------------------------------------

    private requireAi(ctx: OrgContext) {
        if (!ctx.can(BOARD_PERMS.ai)) throw new ForbiddenException({ message: 'AI on boards needs boards.ai.use', code: 'board_ai_forbidden' });
    }

    private async viewer(ctx: OrgContext, id: string): Promise<BoardWithAccess> {
        this.requireAi(ctx);
        const res = await this.access.get(ctx, id);
        if (res.caps.break_glass) await this.audit.record(ctx, 'board.break_glass_access', { resource_type: 'board', resource_id: id, metadata: { title: res.board.title, via: 'ai' } });
        return res;
    }

    private async editor(ctx: OrgContext, id: string): Promise<BoardWithAccess> {
        const res = await this.viewer(ctx, id);
        this.access.assert(res.caps, 'can_edit', 'Your board role cannot edit content', 'board_read_only');
        return res;
    }

    private async userName(ctx: OrgContext) {
        if (!ctx.membership_id) return ctx.service_account_id ? 'Service account' : 'API';
        return memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id));
    }

    // --- AI calls ------------------------------------------------------------------------------------------------

    private unavailable(reason: OrgAiUnavailableReason, message: string): never {
        if (reason === 'ai_not_configured') throw new BadRequestException({ message: NOT_CONNECTED, code: 'ai_not_connected' });
        if (message === AI_KEY_UNREADABLE_MESSAGE) throw new BadRequestException({ message, code: 'ai_key_unreadable' });
        if (reason === 'ai_spend_limit_reached') throw new BadRequestException({ message, code: 'ai_spend_limit_reached' });
        throw new BadGatewayException({ message, code: 'ai_provider_error' });
    }

    /** Structured answer (zod schema); one more try when the model's JSON does not match the schema. */
    private async object<S extends z.ZodTypeAny>(ctx: OrgContext, usage: Usage, schema: S, system: string, prompt: string, maxTokens = 6000): Promise<z.infer<S>> {
        for (let attempt = 0; ; attempt++) {
            const res = await generateOrgAiObject(this.prisma, ctx.organization_id, { schema, system, prompt, maxTokens, track: usage.track });
            usage.attempts++;
            if (res.available === false) {
                if (attempt === 0 && res.reason === 'ai_provider_error' && /no object generated|schema|parse/i.test(res.message)) continue;
                this.unavailable(res.reason, res.message);
            }
            usage.model = res.model;
            usage.input_tokens += res.input_tokens ?? 0;
            usage.output_tokens += res.output_tokens ?? 0;
            if (res.cost !== null) usage.cost = (usage.cost ?? 0) + res.cost;
            return res.object as z.infer<S>;
        }
    }

    /**
     * Plain-text answer "Title: …" + one fenced code block. Code (Mermaid, JSX) is asked as text, not inside JSON:
     * escaping long code in a JSON string is where small models fail most.
     */
    private async code(ctx: OrgContext, usage: Usage, system: string, prompt: string, maxTokens: number): Promise<{ title: string; code: string }> {
        const res = await this.ai.generateText(ctx.organization_id, { system, prompt, maxTokens, track: usage.track });
        usage.attempts++;
        if (res.available === false) this.unavailable(res.reason, res.message);
        usage.model = res.model;
        usage.input_tokens += res.input_tokens ?? 0;
        usage.output_tokens += res.output_tokens ?? 0;
        if (res.cost !== null) usage.cost = (usage.cost ?? 0) + res.cost;
        const text = res.text.trim();
        const title = (/^\s*\**title\**\s*:\s*(.+)$/im.exec(text)?.[1] ?? '').replace(/[*`]/g, '').trim() || 'Untitled';
        const block = /```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i.exec(text)?.[1] ?? text.replace(/^\s*\**title\**\s*:.*$/im, '');
        return { title: title.slice(0, 100), code: block.trim() };
    }

    // --- Engine helpers ------------------------------------------------------------------------------------------

    /**
     * Run one OpenPencil tool on `pageId` (the session's own `run` always works on the first page and refuses tools on
     * the engine's block list). Used for `render`, which this service only ever feeds JSX it re-wrote from literals
     * (see board-ai-jsx.utils) — never model text — so no model-written code runs on the server.
     */
    private async tool(s: BoardSession, name: string, args: Record<string, unknown>, pageId?: string): Promise<any> {
        const m = await this.engine.load();
        const def = (m.tools.ALL_TOOLS as any[]).find((t) => t.name === name);
        if (!def) throw new Error(`Unknown tool ${name}`);
        const figma = new m.figmaApi.FigmaAPI(s.graph);
        if (pageId) {
            const page = figma.getNodeById(pageId);
            if (page) figma.currentPage = page;
        }
        const parsed = m.tools.parseToolArgs(name, m.tools.toolInputFor(def, 'mcp'), args);
        await def.loadFonts(figma, parsed);
        const result = await def.execute(figma, parsed);
        if (result && typeof result === 'object' && 'error' in result && Object.keys(result).length === 1) throw new Error(String(result.error));
        return result;
    }

    private pageId(s: BoardSession, page?: string): string {
        const pages = s.graph.getPages() as any[];
        if (page) {
            if (!pages.some((p) => p.id === page)) throw new Error(`Page not found: ${page}`);
            return page;
        }
        return pages[0]?.id;
    }

    /** Where a new block goes: the caller's x / y, else to the right of everything on the page. */
    private placement(s: BoardSession, pageId: string, x?: number, y?: number) {
        if (x !== undefined) return { x, y: y ?? 0 };
        const page = s.graph.getNode(pageId);
        let maxX = -Infinity;
        let minY = Infinity;
        for (const c of (page?.childIds as string[]) ?? []) {
            const n = s.graph.getNode(c);
            if (!n) continue;
            maxX = Math.max(maxX, n.x + n.width);
            minY = Math.min(minY, n.y);
        }
        if (maxX === -Infinity) return { x: 0, y: y ?? 0 };
        return { x: Math.round(maxX + 200), y: y ?? Math.round(minY) };
    }

    /** Resize a section to hold its children with `pad` around them. */
    private fit(s: BoardSession, sectionId: string, pad = 60) {
        const node = s.graph.getNode(sectionId);
        let maxX = 0;
        let maxY = 0;
        for (const c of (node?.childIds as string[]) ?? []) {
            const n = s.graph.getNode(c);
            if (!n) continue;
            maxX = Math.max(maxX, n.x + n.width);
            maxY = Math.max(maxY, n.y + n.height);
        }
        s.graph.updateNode(sectionId, { width: Math.max(400, Math.round(maxX + pad)), height: Math.max(240, Math.round(maxY + pad)) });
    }

    /** Sticky notes and text on a page: what summarize reads. */
    private notes(s: BoardSession, pageId: string) {
        const out: { id: string; type: string; text: string; in: string | null }[] = [];
        const textOf = (node: any): string | null => {
            const own = typeof node.text === 'string' && node.text.trim() ? node.text : null;
            if (own) return own;
            const body = ((node.childIds as string[]) ?? []).map((c) => s.graph.getNode(c)).find((n: any) => n?.type === 'TEXT' && n.name !== 'Author');
            return body && typeof body.text === 'string' && body.text.trim() ? body.text : null;
        };
        const walk = (id: string, container: string | null) => {
            const node = s.graph.getNode(id);
            if (!node || out.length >= 400) return;
            if (node.type === 'STICKY' || node.type === 'SHAPE_WITH_TEXT') {
                const text = textOf(node);
                if (text) out.push({ id: node.id, type: node.type, text: text.slice(0, 500), in: container });
                return;
            }
            if (node.type === 'TEXT') {
                if (typeof node.text === 'string' && node.text.trim()) out.push({ id: node.id, type: 'TEXT', text: node.text.slice(0, 500), in: container });
                return;
            }
            const next = node.type === 'SECTION' || node.type === 'FRAME' ? node.name ?? container : container;
            for (const c of (node.childIds as string[]) ?? []) walk(c, next);
        };
        for (const c of (s.graph.getNode(pageId)?.childIds as string[]) ?? []) walk(c, null);
        return out;
    }

    private auditMeta(usage: Usage, extra: Record<string, unknown>) {
        // "usage.input / output": keys containing "token" are redacted by the audit writer.
        return { model: usage.model, usage: { input: usage.input_tokens, output: usage.output_tokens }, cost: usage.cost, attempts: usage.attempts, ...extra };
    }

    // --- Generate ------------------------------------------------------------------------------------------------

    /** 21 §14 — generate a diagram (Mermaid → shapes), a wireframe (design JSX → frames) or brainstorm sticky notes. */
    async generate(ctx: OrgContext, id: string, dto: AiGenerateDto) {
        const { board, caps } = await this.editor(ctx, id);
        const userName = await this.userName(ctx);
        const feature = dto.kind === 'diagram' ? 'boards.diagram' : dto.kind === 'wireframe' ? 'boards.wireframe' : 'boards.stickies';
        const usage: Usage = { model: null, input_tokens: 0, output_tokens: 0, cost: null, attempts: 0, track: { feature, ctx, record: { type: 'board', id: board.id } } };
        const material = dto.source_text?.trim() ? `\n\nMaterial to generate from:\n"""\n${dto.source_text.trim()}\n"""` : '';
        const request = `Request: ${dto.prompt}${material}`;

        let out: { node_id: string; title: string; node_ids?: string[]; warnings?: string[] };
        if (dto.kind === 'diagram') out = await this.generateDiagram(ctx, board, caps, dto, request, usage, userName);
        else if (dto.kind === 'wireframe') out = await this.generateWireframe(ctx, board, caps, dto, request, usage, userName);
        else out = await this.generateStickies(ctx, board, caps, dto, request, usage, userName);

        await this.audit.record(ctx, 'board.ai_generated', {
            resource_type: 'board', resource_id: board.id,
            metadata: this.auditMeta(usage, { kind: dto.kind, node_id: out.node_id, title: out.title, prompt: dto.prompt.slice(0, 200), with_material: !!material }),
        });
        return { kind: dto.kind, ...out, name: `${AI_PREFIX}${out.title}`, model: usage.model, usage: { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cost_usd: usage.cost, attempts: usage.attempts } };
    }

    private async generateDiagram(ctx: OrgContext, board: BoardWithAccess['board'], caps: BoardWithAccess['caps'], dto: AiGenerateDto, request: string, usage: Usage, userName: string) {
        let feedback = '';
        for (let attempt = 0; ; attempt++) {
            const draft = await this.code(ctx, usage, DIAGRAM_SYSTEM, request + feedback, 8000);
            const mermaid = cleanMermaid(draft.code);
            const title = draft.title;
            try {
                return await this.docs.edit(ctx, board, caps, async (s) => {
                    const pageId = this.pageId(s, dto.page);
                    const at = this.placement(s, pageId, dto.x, dto.y);
                    const section = await this.tool(s, 'create_shape', { type: 'SECTION', parent_id: pageId, x: at.x, y: at.y, width: 800, height: 600, name: `${AI_PREFIX}${title}` });
                    const imported = await this.tool(s, 'import_mermaid', { mermaid, parent_id: section.id, x: 60, y: 100 });
                    this.fit(s, section.id);
                    const ids = imported && typeof imported === 'object' ? Object.values(imported as Record<string, unknown>).flatMap((v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v as Record<string, unknown>).filter((x): x is string => typeof x === 'string') : [])) : [];
                    return { node_id: section.id as string, title, node_ids: [...new Set(ids)].slice(0, 500), mermaid };
                }, { userName });
            } catch (error) {
                const message = (error as Error).message;
                if (attempt >= 1) {
                    throw new BadRequestException({ message: /elk|hierarchy/i.test(message) ? 'The generated diagram could not be laid out. Try a simpler request.' : `The generated diagram could not be imported: ${message}`, code: 'board_ai_diagram_failed' });
                }
                this.logger.debug(`AI diagram import failed, retrying: ${message}`);
                feedback = `\n\nYour previous answer failed to import with this error:\n${message.slice(0, 600)}\nPrevious Mermaid:\n${mermaid.slice(0, 8000)}\nFix it: a plain "flowchart" with no subgraphs, quoted labels and simple node ids.`;
            }
        }
    }

    private async generateWireframe(ctx: OrgContext, board: BoardWithAccess['board'], caps: BoardWithAccess['caps'], dto: AiGenerateDto, request: string, usage: Usage, userName: string) {
        let feedback = '';
        for (let attempt = 0; ; attempt++) {
            const draft = await this.code(ctx, usage, WIREFRAME_SYSTEM, request + feedback, 16_000);
            const title = draft.title;
            let jsx: string;
            try {
                // Parse the model's JSX into a tree of literals and write it again: only that rewritten JSX is rendered.
                jsx = jsxFromTree(parseDesignJsx(draft.code));
            } catch (error) {
                if (attempt >= 1) throw new BadRequestException({ message: `The generated wireframe was not valid design JSX: ${(error as Error).message}`, code: 'board_ai_wireframe_failed' });
                feedback = `\n\nYour previous JSX was rejected: ${(error as Error).message}\nWrite only the allowed elements with literal attribute values, one root <Frame>.`;
                continue;
            }
            try {
                return await this.docs.edit(ctx, board, caps, async (s) => {
                    const pageId = this.pageId(s, dto.page);
                    const at = this.placement(s, pageId, dto.x, dto.y);
                    const rendered = await this.tool(s, 'render', { jsx, parent_id: pageId, x: at.x, y: at.y }, pageId);
                    const rootId = rendered?.id as string;
                    if (!rootId || !s.graph.getNode(rootId)) throw new Error('The renderer returned no layer');
                    s.graph.updateNode(rootId, { name: `${AI_PREFIX}${title}` });
                    return { node_id: rootId, title, warnings: Array.isArray(rendered?.warnings) ? (rendered.warnings as string[]).slice(0, 20) : undefined };
                }, { userName });
            } catch (error) {
                const message = (error as Error).message;
                if (attempt >= 1) throw new BadRequestException({ message: `The generated wireframe could not be rendered: ${message}`, code: 'board_ai_wireframe_failed' });
                feedback = `\n\nYour previous JSX failed to render with this error:\n${message.slice(0, 600)}\nFix it.`;
            }
        }
    }

    private async generateStickies(ctx: OrgContext, board: BoardWithAccess['board'], caps: BoardWithAccess['caps'], dto: AiGenerateDto, request: string, usage: Usage, userName: string) {
        const count = dto.count ?? 12;
        const draft = await this.object(ctx, usage, StickiesOut, STICKIES_SYSTEM, `${request}\n\nWrite exactly ${count} ideas.`, 4000);
        const ideas = draft.ideas.slice(0, Math.max(count, 1));
        const title = draft.title.trim().slice(0, 100);
        const cols = Math.min(4, ideas.length);
        return this.docs.edit(ctx, board, caps, async (s) => {
            const pageId = this.pageId(s, dto.page);
            const at = this.placement(s, pageId, dto.x, dto.y);
            const rows = Math.ceil(ideas.length / cols);
            const section = await this.tool(s, 'create_shape', { type: 'SECTION', parent_id: pageId, x: at.x, y: at.y, width: cols * 260 + 80, height: rows * 260 + 120, name: `${AI_PREFIX}${title}` });
            // Same sticky helper as the bulk sticky path (POST /boards/:id/stickies), inside the section.
            const ids: string[] = [];
            for (let i = 0; i < ideas.length; i++) {
                const col = i % cols;
                const row = Math.floor(i / cols);
                ids.push(await addSticky(s, section.id, 40 + 120 + col * 260, 80 + 120 + row * 260, ideas[i].text, ideas[i].color ?? 'yellow'));
            }
            return { node_id: section.id as string, title, node_ids: ids };
        }, { userName: `${userName} · AI` });
    }

    // --- Summarize -----------------------------------------------------------------------------------------------

    /** 21 §14 — cluster sticky notes into themes, summarize, propose tasks (returned only; a person creates them). */
    async summarize(ctx: OrgContext, id: string, dto: AiSummarizeDto) {
        const { board, caps } = dto.write_to_board ? await this.editor(ctx, id) : await this.viewer(ctx, id);
        const { pageId, notes } = await this.docs.read(board.id, (s) => {
            const pageId = this.pageId(s, dto.page);
            return { pageId, notes: this.notes(s, pageId) };
        });
        if (!notes.length) throw new BadRequestException({ message: 'There are no sticky notes or text on this page to summarize', code: 'board_ai_nothing_to_summarize' });

        let text = '';
        for (const n of notes) {
            const line = `[${n.id}]${n.in ? ` (in "${n.in}")` : ''} ${n.text.replace(/\s+/g, ' ')}\n`;
            if (text.length + line.length > MAX_BOARD_TEXT) break;
            text += line;
        }
        const usage: Usage = { model: null, input_tokens: 0, output_tokens: 0, cost: null, attempts: 0, track: { feature: 'boards.summarize', ctx, record: { type: 'board', id: board.id } } };
        const result = await this.object(ctx, usage, SummaryOut, SUMMARY_SYSTEM, `Board: ${board.title}\n\nNotes (one per line, id in brackets):\n${text}`, 6000);
        const known = new Set(notes.map((n) => n.id));
        const themes = result.themes.map((t) => ({ title: t.title, summary: t.summary, sticky_ids: [...new Set(t.sticky_ids.filter((sid) => known.has(sid)))] }));
        const summary = result.summary.trim();

        let nodeId: string | null = null;
        if (dto.write_to_board) {
            const jsx = summaryJsx(board.title, summary, themes, result.proposed_tasks);
            const userName = await this.userName(ctx);
            nodeId = await this.docs.edit(ctx, board, caps, async (s) => {
                const at = this.placement(s, pageId);
                const rendered = await this.tool(s, 'render', { jsx, parent_id: pageId, x: at.x, y: at.y }, pageId);
                return (rendered?.id as string) ?? null;
            }, { userName });
        }
        await this.audit.record(ctx, 'board.ai_summarized', {
            resource_type: 'board', resource_id: board.id,
            metadata: this.auditMeta(usage, { page: pageId, notes: notes.length, themes: themes.length, proposed_tasks: result.proposed_tasks.length, wrote_to_board: !!nodeId, node_id: nodeId }),
        });
        return {
            page: pageId, summary, themes, proposed_tasks: result.proposed_tasks, node_id: nodeId, notes_read: notes.length,
            model: usage.model, usage: { input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cost_usd: usage.cost },
        };
    }

    // --- Lint ----------------------------------------------------------------------------------------------------

    /** 21 §14 "lint a design": engine checks (no AI key needed): lint rules, spacing grid, colour palette. */
    async lint(ctx: OrgContext, id: string, dto: AiLintDto) {
        const { board } = await this.viewer(ctx, id);
        return this.docs.read(board.id, async (s) => {
            const pageId = this.pageId(s, dto.page);
            if (dto.node && !s.graph.getNode(dto.node)) throw new Error(`Node not found: ${dto.node}`);
            const lint = await this.tool(s, 'lint', { ...(dto.node ? { ids: [dto.node] } : {}), preset: dto.preset, ...(dto.rules?.length ? { rules: dto.rules } : {}), limit: dto.limit }, pageId);
            const [spacing, colors] = await Promise.all([
                this.tool(s, 'analyze_spacing', {}, pageId).catch(() => null),
                this.tool(s, 'analyze_colors', { show_similar: true }, pageId).catch(() => null),
            ]);
            const issues = ((lint?.issues as any[]) ?? []).map((i) => ({
                rule: i.rule as string,
                severity: i.severity as string,
                message: i.message as string,
                node_id: (i.node_id ?? null) as string | null,
                node_name: (i.node_name ?? null) as string | null,
                path: (i.path ?? null) as string | null,
                suggestion: (i.suggest ?? null) as string | null,
                /** lint_fix applies it without suggestions:true. */
                fixable: !!i.fix,
                fix: i.fix ?? null,
                suggestions: i.suggestions ?? [],
            }));
            return {
                page: pageId,
                counts: { errors: lint?.errors ?? 0, warnings: lint?.warnings ?? 0, info: lint?.info ?? 0, fixable: lint?.fixable ?? 0, ignored: lint?.ignored ?? 0 },
                issues,
                spacing,
                colors,
            };
        });
    }

    /** Apply lint fixes through the engine's lint_fix (EDITOR). */
    async lintFix(ctx: OrgContext, id: string, dto: AiLintFixDto): Promise<LintFixResult & { page: string; result?: unknown }> {
        const { board, caps } = await this.editor(ctx, id);
        const userName = await this.userName(ctx);
        const result = await this.docs.edit(ctx, board, caps, async (s) => {
            const pageId = this.pageId(s, dto.page);
            const ids = (dto.ids ?? []).filter((n) => s.graph.getNode(n));
            const out = await this.tool(s, 'lint_fix', { ...(ids.length ? { ids } : {}), preset: dto.preset, ...(dto.rules?.length ? { rules: dto.rules } : {}), suggestions: dto.suggestions }, pageId);
            return { page: pageId, ...(out && typeof out === 'object' ? out : { result: out }) };
        }, { userName });
        const applied = Array.isArray(result.applied) ? result.applied.length : null;
        await this.audit.record(ctx, 'board.ai_lint_fixed', { resource_type: 'board', resource_id: board.id, metadata: { page: result.page, ids: dto.ids?.slice(0, 50) ?? null, rules: dto.rules ?? null, suggestions: dto.suggestions, applied } });
        return result;
    }

    // --- Ask -----------------------------------------------------------------------------------------------------

    /** 21 §14 "ask about this board": answered from the outline the asker can read (VIEWER). */
    async ask(ctx: OrgContext, id: string, dto: AiAskDto) {
        const { board } = await this.viewer(ctx, id);
        const desc = await this.docs.read(board.id, (s) => {
            if (dto.page) this.pageId(s, dto.page);
            return describeGraph(s.graph);
        });
        const outline = desc.outline.length > MAX_BOARD_TEXT ? `${desc.outline.slice(0, MAX_BOARD_TEXT)}\n… (outline cut off)` : desc.outline;
        const res = await this.ai.generateText(ctx.organization_id, {
            system: ASK_SYSTEM,
            prompt: `Board: "${board.title}" (${board.kind.toLowerCase()})${dto.page ? `\nThe person is looking at page ${dto.page}.` : ''}\n\nOutline:\n${outline || '(empty board)'}\n\nQuestion: ${dto.question}`,
            maxTokens: 1500,
            track: { feature: 'boards.ask', ctx, record: { type: 'board', id: board.id } },
        });
        if (res.available === false) this.unavailable(res.reason, res.message);
        await this.audit.record(ctx, 'board.ai_asked', {
            resource_type: 'board', resource_id: board.id,
            metadata: { model: res.model, usage: { input: res.input_tokens, output: res.output_tokens }, cost: res.cost, question: dto.question.slice(0, 200) },
        });
        return { answer: res.text.trim(), model: res.model, usage: { input_tokens: res.input_tokens, output_tokens: res.output_tokens, cost_usd: res.cost } };
    }
}

/**
 * Mermaid from a model: no code fences, and no `subgraph … end` blocks (the engine's layout fails on them, 21 §6) —
 * their nodes and edges stay, flattened into the main flowchart.
 */
export function cleanMermaid(source: string): string {
    let text = source.trim();
    const fence = /```(?:mermaid)?\s*\n([\s\S]*?)```/i.exec(text);
    if (fence) text = fence[1].trim();
    const out: string[] = [];
    let depth = 0;
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (/^subgraph\b/i.test(line)) { depth++; continue; }
        if (depth > 0 && /^end\s*;?$/i.test(line)) { depth--; continue; }
        if (depth > 0 && /^direction\s+(TB|TD|BT|LR|RL)\s*;?$/i.test(line)) continue;
        // Edge labels: `-->| "1..*" |` does not parse; `-->|"1..*"|` does.
        out.push(raw.replace(/\|\s*"([^"|]*)"\s*\|/g, '|"$1"|'));
    }
    return out.join('\n').trim();
}

/** The summary block written on the board: JSX built only from JSON literals (safe to render). */
function summaryJsx(title: string, summary: string, themes: { title: string; summary: string; sticky_ids: string[] }[], tasks: { title: string; description: string }[]) {
    const tint = ['#FFF4CC', '#DCEFFF', '#E3F7E1', '#FFE3EE', '#FFEBD6', '#ECE4FF', '#F1F1F1'];
    return jsxFromTree({
        tag: 'Frame',
        attrs: { name: `${AI_PREFIX}Summary`, w: 720, h: 'hug', bg: '#FFFFFF', stroke: '#E5E7EB', strokeWidth: 1, rounded: 16, p: 32, gap: 20, flex: 'col' },
        children: [
            { tag: 'Text', attrs: { name: 'Title', size: 28, weight: 'bold', color: '#111827', w: 'fill' }, children: [`Summary: ${title}`] },
            { tag: 'Text', attrs: { name: 'Summary', size: 16, color: '#374151', lineHeight: 24, w: 'fill' }, children: [summary] },
            ...themes.map((t, i) => ({
                tag: 'Frame',
                attrs: { name: `Theme: ${t.title}`.slice(0, 120), w: 'fill', h: 'hug', bg: tint[i % tint.length], rounded: 12, p: 16, gap: 6, flex: 'col' },
                children: [
                    { tag: 'Text', attrs: { size: 18, weight: 'bold', color: '#111827', w: 'fill' }, children: [t.title] },
                    { tag: 'Text', attrs: { size: 14, color: '#374151', lineHeight: 20, w: 'fill' }, children: [t.summary] },
                    { tag: 'Text', attrs: { size: 12, color: '#6B7280', w: 'fill' }, children: [`${t.sticky_ids.length} note${t.sticky_ids.length === 1 ? '' : 's'}`] },
                ],
            })),
            ...(tasks.length
                ? [{
                    tag: 'Frame',
                    attrs: { name: 'Proposed tasks', w: 'fill', h: 'hug', gap: 6, flex: 'col' },
                    children: [
                        { tag: 'Text', attrs: { size: 18, weight: 'bold', color: '#111827', w: 'fill' }, children: ['Proposed tasks'] },
                        ...tasks.map((t) => ({ tag: 'Text', attrs: { size: 14, color: '#374151', lineHeight: 20, w: 'fill' }, children: [`• ${t.title}`] })),
                    ],
                }]
                : []),
        ],
    });
}
