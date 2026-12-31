import { HttpException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { McpRegistry, McpTool, isReadOnlyTool } from '@/core/mcp/mcp.registry';
import { McpService } from '@/core/mcp/mcp.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { Bm25Index, tokenize } from '@/modules/help/help-content.utils';
import { HelpService } from '@/modules/help/help.service';
import { McpToolMode } from 'generated/prisma';
import { McpToolModes, McpToolPermissionsService, mcpToolTitle } from '@/core/mcp/mcp-tool-permissions.service';
import { AssistantToolCallPart, AssistantToolDefinition } from './assistant.types';
import { compactJson, compactText, truncate } from '@/shared/utils/tool-results/compact-json';

/** MCP client name on the ApiCall, audit and activity rows of the assistant's tool calls. */
export const ASSISTANT_CLIENT_NAME = 'Logiqdev Assistant';

const SearchGuideInput = z.object({
    query: z.string().min(1).max(200).describe('What the user wants to do, in plain words, e.g. "invoice a lead".'),
});
const ReadGuideInput = z.object({
    slug: z.string().min(1).max(120).describe('Article slug from search_guide.'),
});
const FindToolsInput = z.object({
    query: z.string().max(200).optional().describe('What you want to do or read, e.g. "create invoice", "list leads", "convert lead".'),
    names: z.array(z.string().max(120)).max(10).optional().describe('Exact tool names to get the input schema of (from the tool index or the Guide).'),
});
const RunToolInput = z.object({
    name: z.string().min(1).max(120).describe('Exact tool name returned by find_tools.'),
    arguments: z.record(z.string(), z.unknown()).default({}).describe('Arguments matching the tool\'s input schema.'),
});

const SCHEMAS = { search_guide: SearchGuideInput, read_guide_article: ReadGuideInput, find_tools: FindToolsInput, run_tool: RunToolInput } as const;
export type AssistantToolName = keyof typeof SCHEMAS;

const DESCRIPTIONS: Record<AssistantToolName, string> = {
    search_guide: 'Search the Logiqdev OS Guide (product documentation) for how to do something in the app. Use it for every "how do I…" question before answering, and before multi-step tasks. Returns article slugs, titles and summaries.',
    read_guide_article: 'Read one Guide article: exact steps, the screens to link (root-relative paths such as /billing/invoices), the permissions needed and the tools that do the same thing.',
    find_tools: 'Find ACTIONS (tools) that read or change data in the user\'s organization and get their input schemas. Search by what you want to do ("update task", "list deals"), never by a record\'s name: it does not search records. To find a record the user names (a task, deal, company…), run_tool its list/search tool (for example tasks_tasks_list with a search text) and use the id from the result. Only tools the user is allowed to use are returned (tools set to Never are left out); needs_user_approval says whether a run waits for the user.',
    run_tool: 'Run one tool with the user\'s own permissions. Read tools run immediately. Tools that change data (create, update, send, delete…) are shown to the user to approve first, unless the user set the tool to Always allow; the result tells you whether they approved. Tools set to Never are refused.',
};

/** The assistant's four tools as JSON Schema (stable for the whole conversation, so the prompt cache keeps working). */
export const ASSISTANT_TOOLS: AssistantToolDefinition[] = (Object.keys(SCHEMAS) as AssistantToolName[]).map((name) => {
    const schema = z.toJSONSchema(SCHEMAS[name], { unrepresentable: 'any' }) as Record<string, unknown>;
    delete schema.$schema;
    return { name, description: DESCRIPTIONS[name], input_schema: schema };
});

/** Validate a tool input from the model; null with the reason when it does not match the schema. */
export function parseAssistantToolInput(name: string, input: unknown): { ok: true; input: Record<string, unknown> } | { ok: false; error: string } {
    const schema = SCHEMAS[name as AssistantToolName];
    if (!schema) return { ok: false, error: `Unknown tool ${name}. Use search_guide, read_guide_article, find_tools or run_tool.` };
    const parsed = schema.safeParse(input ?? {});
    return parsed.success ? { ok: true, input: parsed.data as Record<string, unknown> } : { ok: false, error: z.prettifyError(parsed.error) };
}


/**
 * The assistant's tools (21). Guide tools read the product documentation; `find_tools` / `run_tool` expose every MCP tool
 * the member may use (McpRegistry.listFor) minus the ones set to Never in the MCP tool permissions, and every run goes
 * through McpService.callTool — the same permission check, tool-permission check, argument validation, audit trail and
 * ApiCall log as an MCP client, with channel ASSISTANT. The member's own modes always apply here (it is their agent).
 */
/** Characters of tool entries (with input schemas) one find_tools result holds, below the result limit. */
const FIND_TOOLS_BUDGET = 70_000;
/** Input schemas longer than this mark a write as complex (smart model routing). */
const COMPLEX_SCHEMA_CHARS = 3_000;

@Injectable()
export class AssistantToolsService {
    private index: Bm25Index | null = null;
    private complex: Set<string> | null = null;

    constructor(
        private readonly registry: McpRegistry,
        private readonly mcp: McpService,
        private readonly help: HelpService,
        private readonly permissions: McpToolPermissionsService,
    ) { }

    /**
     * Names of the MCP tools the member may use, grouped by module, for the system prompt (tool index). Tools set to
     * Never (member or organization) are left out. Frozen per conversation by the caller (prompt cache); run_tool still
     * enforces the current modes.
     */
    async toolIndex(ctx: OrgContext) {
        const modes = await this.permissions.modes(ctx, true);
        const byModule = new Map<string, string[]>();
        for (const t of this.registry.listFor(ctx)) {
            if (this.permissions.effective(t, modes).mode === 'BLOCK') continue;
            const list = byModule.get(t.module) ?? [];
            list.push(t.name);
            byModule.set(t.module, list);
        }
        return [...byModule.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([module, names]) => `${module}: ${names.sort().join(', ')}`).join('\n');
    }

    /**
     * Classify a run_tool call before running it: does it exist for this member, is it blocked (Never), does it need the
     * member's approval (Ask) or does it run at once (Always allow / read-only)? Always evaluated against the CURRENT
     * organization policy and member modes, whatever the conversation's tool index says.
     */
    async describeRun(ctx: OrgContext, input: Record<string, unknown>): Promise<
        | { ok: true; tool: McpTool; read_only: boolean; title: string; mode: McpToolMode; can_always_allow: boolean }
        | { ok: false; error: string }
    > {
        const name = String(input.name ?? '');
        const tool = this.registry.listFor(ctx).find((t) => t.name === name);
        if (!tool) return { ok: false, error: `Tool "${name}" does not exist or the user is not allowed to use it. Call find_tools to see the available tools.` };
        const eff = this.permissions.effective(tool, await this.permissions.modes(ctx, true));
        if (eff.mode === 'BLOCK') return { ok: false, error: `${this.permissions.blockedMessage(name, eff)} Explain how to do it in the app, using the Guide.` };
        // Check the arguments now, before a write is shown to the member for approval: a card that would only fail after
        // "Approve" wastes their click. Unknown fields are errors too (zod would silently drop them, hiding the intent).
        const args = (input.arguments ?? {}) as Record<string, unknown>;
        const shape = (tool.input as unknown as { shape?: Record<string, unknown> }).shape;
        const unknown = shape && args && typeof args === 'object' ? Object.keys(args).filter((k) => !(k in shape)) : [];
        const parsed = tool.input.safeParse(args);
        if (unknown.length || !parsed.success) {
            const problems = [unknown.length ? `Unknown fields: ${unknown.join(', ')}.` : null, parsed.success ? null : z.prettifyError(parsed.error)].filter(Boolean).join('\n');
            return { ok: false, error: `Invalid arguments for ${name} (nothing was run):\n${problems}\nInput schema:\n${JSON.stringify(this.registry.jsonSchema(tool))}` };
        }
        return { ok: true, tool, read_only: isReadOnlyTool(tool), title: mcpToolTitle(tool), mode: eff.mode, can_always_allow: eff.max === 'ALLOW' };
    }

    /**
     * Run a tool call whose input is already valid. run_tool writes must be approved by the member (`member_approved`) or
     * set to Always allow before this; a tool set to Never is refused here and again by McpService, so the current modes
     * are enforced on every run.
     */
    async execute(ctx: OrgContext, call: AssistantToolCallPart, opts?: { member_approved?: boolean }): Promise<Pick<AssistantToolCallPart, 'result' | 'is_error' | 'api_call_id'>> {
        const input = call.input;
        switch (call.name as AssistantToolName) {
            case 'search_guide': {
                const found = this.help.search({ q: String(input.query ?? ''), limit: 6 });
                if (!found.results.length) return { result: 'No Guide article matches. Try other words, or answer from the tools and say the Guide has no article on it.' };
                return { result: compactJson(found.results.map((r) => ({ slug: r.slug, title: r.title, summary: r.summary, path: r.path }))) };
            }
            case 'read_guide_article': {
                try {
                    const a = this.help.article(String(input.slug ?? ''));
                    return { result: truncate(`# ${a.title}\nGuide link: ${a.path}\nPermissions: ${a.permissions.join(', ') || '—'}\nTools: ${a.mcp_tools.join(', ') || '—'}\n\n${a.body}\n\nRelated: ${a.related.map((r) => `${r.title} (${r.slug})`).join('; ') || '—'}`) };
                } catch {
                    return { result: `No Guide article with slug "${String(input.slug)}". Use search_guide first.`, is_error: true };
                }
            }
            case 'find_tools':
                return {
                    // Not pruned: input schemas must reach the model whole (long enums, empty objects).
                    result: truncate(JSON.stringify({
                        ...this.findTools(ctx, input as z.infer<typeof FindToolsInput>, await this.permissions.modes(ctx, true)),
                        note: 'These are actions, not records. To act on a record the user named, first run_tool a list/search tool to get its id, then pass that id.',
                    })),
                };
            case 'run_tool': {
                const run = await this.describeRun(ctx, input);
                if ('error' in run) return { result: run.error, is_error: true };
                try {
                    const res = (await this.mcp.callTool({ ...ctx, channel: 'assistant' }, run.tool.name, (input.arguments ?? {}) as Record<string, unknown>, ASSISTANT_CLIENT_NAME, undefined, opts)) as {
                        isError?: boolean;
                        content?: { type: string; text?: string }[];
                        structuredContent?: Record<string, unknown>;
                        _meta?: { call_id?: string };
                    };
                    // Compact form of the result (the text content is indented JSON made for MCP clients).
                    const text = (res.content ?? []).map((c) => c.text ?? '').join('\n');
                    const result = !res.isError && res.structuredContent ? compactJson(res.structuredContent) : compactText(text || '{"ok":true}');
                    return { result, is_error: !!res.isError, api_call_id: res._meta?.call_id };
                } catch (error) {
                    const message = error instanceof HttpException ? (error.getResponse() as { message?: string })?.message ?? error.message : (error as Error).message;
                    return { result: `Tool failed: ${Array.isArray(message) ? message.join('; ') : String(message)}`, is_error: true };
                }
            }
            default:
                return { result: `Unknown tool ${call.name}.`, is_error: true };
        }
    }

    private findTools(ctx: OrgContext, input: z.infer<typeof FindToolsInput>, modes: McpToolModes) {
        const mode = (t: McpTool) => this.permissions.effective(t, modes).mode;
        // Tools set to Never are not offered at all (as if the user could not use them).
        const allowed = this.registry.listFor(ctx).filter((t) => mode(t) !== 'BLOCK');
        const byName = new Map(allowed.map((t) => [t.name, t]));
        const picked: McpTool[] = [];
        for (const n of input.names ?? []) {
            const t = byName.get(n);
            if (t && !picked.includes(t)) picked.push(t);
        }
        if (input.query?.trim()) {
            // BM25 over name + description, then tools whose NAME holds more of the query's words first
            // ("list tasks" → tasks_tasks_list before tasks_tasks_archive, whose description mentions listing).
            const words = new Set(tokenize(input.query));
            const nameHits = (name: string) => tokenize(name.replace(/_/g, ' ')).filter((w) => words.has(w)).length;
            const ranked = this.toolSearch().search(input.query, 60)
                .map((hit, i) => ({ tool: byName.get(hit.id), i }))
                .filter((h): h is { tool: McpTool; i: number } => !!h.tool)
                .map((h) => ({ ...h, n: nameHits(h.tool.name) }))
                .sort((a, b) => b.n - a.n || a.i - b.i);
            for (const { tool } of ranked) {
                if (!picked.includes(tool)) picked.push(tool);
                if (picked.length >= 8) break;
            }
        }
        const missing = (input.names ?? []).filter((n) => !byName.has(n));
        // Whole tools only, as many as fit in one result: a schema cut in the middle is worse than none. The rest are
        // named so the model can ask for them (find_tools with names).
        const tools: Record<string, unknown>[] = [];
        const more: { name: string; description: string }[] = [];
        let size = 0;
        for (const t of picked.slice(0, 10)) {
            const entry = { name: t.name, description: t.description, changes_data: !isReadOnlyTool(t), needs_user_approval: mode(t) === 'ASK', sensitive: !!t.sensitive, input_schema: this.registry.jsonSchema(t) };
            const length = JSON.stringify(entry).length;
            if (tools.length && size + length > FIND_TOOLS_BUDGET) more.push({ name: t.name, description: t.description.slice(0, 200) });
            else {
                tools.push(entry);
                size += length;
            }
        }
        return {
            tools,
            ...(more.length && { more_tools: more, more_tools_note: 'Their schemas did not fit in this result: call find_tools with names to get them.' }),
            ...(missing.length && { not_available: missing }),
            ...(!picked.length && { hint: 'No matching tool the user can use. Try other words, or explain the steps from the Guide instead.' }),
        };
    }

    /** BM25 index over every registered tool (name words ×3, description ×1), built once. */
    /**
     * Writes where a small model tends to guess inputs (smart routing moves to the strong model): workflow edits, and every
     * write whose input schema is large (invoices with lines, lead conversion, events with recurrence …).
     */
    isComplexTool(name: string): boolean {
        if (!this.complex) {
            this.complex = new Set(
                this.registry.all()
                    .filter((t) => !isReadOnlyTool(t) && (t.name.startsWith('automation_rules_') || JSON.stringify(this.registry.jsonSchema(t)).length > COMPLEX_SCHEMA_CHARS))
                    .map((t) => t.name),
            );
        }
        return this.complex.has(name);
    }

    private toolSearch() {
        if (!this.index) {
            this.index = new Bm25Index();
            for (const t of this.registry.all()) this.index.add(t.name, [{ text: t.name.replace(/_/g, ' '), weight: 3 }, { text: t.description, weight: 1 }]);
        }
        return this.index;
    }
}
