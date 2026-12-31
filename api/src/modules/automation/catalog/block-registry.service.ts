import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AutomationActionKind } from 'generated/prisma';
import { McpRegistry, McpTool, holdsToolPermission, isReadOnlyTool } from '@/core/mcp/mcp.registry';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TEMPLATE_FILTERS } from '../engine/engine.utils';
import { BLOCK_BY_KEY, BLOCK_CATALOG, BlockDefinition, FIELD_VALUE_SHAPES, TOOL_BLOCK_PREFIX, portsOf } from './block-catalog';

export interface ResolvedBlock {
    def: BlockDefinition;
    /** The MCP tool the block runs through (tool blocks and curated module blocks). */
    tool?: McpTool;
    destructive: boolean;
}

/** `crm_companies_update` → "Companies update"; the module is shown as the group. */
export function toolTitle(name: string) {
    const parts = name.split('_').slice(1);
    const text = parts.join(' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Record pickers of the builder: each kind is served by a module's list tool, under the caller's own permissions. */
const LOOKUPS: Record<string, { tool: string; label: (r: Record<string, unknown>) => string; hint?: (r: Record<string, unknown>) => string | null }> = {
    company: { tool: 'crm_companies_list', label: (r) => String(r.name ?? r.id) },
    contact: { tool: 'crm_contacts_list', label: (r) => String(r.full_name ?? ([r.first_name, r.last_name].filter(Boolean).join(' ') || r.email || r.id)), hint: (r) => (r.email ? String(r.email) : null) },
    deal: { tool: 'crm_deals_list', label: (r) => String(r.name ?? r.title ?? r.id) },
    lead: { tool: 'crm_leads_list', label: (r) => String(r.name ?? r.id), hint: (r) => (r.email ? String(r.email) : null) },
    project: { tool: 'projects_projects_list', label: (r) => (r.code ? `${r.code} · ${r.name}` : String(r.name ?? r.id)) },
    task: { tool: 'tasks_tasks_list', label: (r) => String(r.title ?? r.id), hint: (r) => (r.number ? String(r.number) : null) },
    ticket: { tool: 'support_tickets_read', label: (r) => String(r.subject ?? r.id), hint: (r) => (r.number ? String(r.number) : null) },
    channel: { tool: 'messaging_channels_list', label: (r) => (r.name ? `#${r.name}` : String(r.id)) },
    space: { tool: 'docs_spaces_list', label: (r) => String(r.name ?? r.id) },
    contract: { tool: 'contracts_contracts_list', label: (r) => String(r.title ?? r.name ?? r.id), hint: (r) => (r.number ? String(r.number) : null) },
    proposal: { tool: 'proposals_proposals_list', label: (r) => String(r.title ?? r.name ?? r.id), hint: (r) => (r.number ? String(r.number) : null) },
    invoice: { tool: 'finance_invoices_read', label: (r) => String(r.number ?? r.id), hint: (r) => (r.total ? String(r.total) : null) },
};

/** Guess a record picker for a tool input field by its name (`company_id` → company). */
const FIELD_RECORDS: Record<string, string> = {
    company_id: 'company', customer_id: 'company', contact_id: 'contact', deal_id: 'deal', lead_id: 'lead', project_id: 'project', task_id: 'task',
    ticket_id: 'ticket', channel_id: 'channel', space_id: 'space', contract_id: 'contract', proposal_id: 'proposal', invoice_id: 'invoice',
};
const FIELD_MEMBERS = /^(membership_id|owner_membership_id|assignee_membership_id|.*_membership_id)$/;
const FIELD_MEMBER_LISTS = /^(assignee_ids|membership_ids|.*_membership_ids|participant_ids|watcher_ids)$/;

/**
 * 20 §4 — the block library of the canvas builder: built-in and curated blocks plus one block per MCP tool of the
 * platform (`tool.<name>`), so every module feature is a block without extra work per feature. The engine resolves
 * every node type through here.
 */
@Injectable()
export class BlockRegistryService {
    constructor(
        private readonly mcp: McpRegistry,
        private readonly toolPermissions: McpToolPermissionsService,
    ) { }

    /** Resolve a node type to its block. Unknown types → null. */
    resolve(type: string): ResolvedBlock | null {
        if (type.startsWith(TOOL_BLOCK_PREFIX)) {
            const tool = this.mcp.get(type.slice(TOOL_BLOCK_PREFIX.length));
            if (!tool) return null;
            return { def: this.toolBlock(tool), tool, destructive: !!tool.sensitive };
        }
        const def = BLOCK_BY_KEY.get(type);
        if (!def) return null;
        const tool = def.executor.type === 'mcp' ? this.mcp.get(def.executor.tool) : undefined;
        return { def, tool, destructive: !!def.is_destructive || !!def.is_customer_facing || !!tool?.sensitive };
    }

    private toolBlock(tool: McpTool): BlockDefinition {
        const readOnly = isReadOnlyTool(tool);
        return {
            key: `${TOOL_BLOCK_PREFIX}${tool.name}`,
            module: tool.module,
            category: 'module',
            name: toolTitle(tool.name),
            description: tool.description,
            kind: readOnly ? AutomationActionKind.CUSTOM : AutomationActionKind.UPDATE_FIELD,
            executor: { type: 'mcp', tool: tool.name },
            ports: ['out'],
            required_permission: tool.permission,
            is_destructive: !!tool.sensitive,
            retryable: true,
            fields: [],
        };
    }

    /** Library for the builder: built-in / curated blocks with fields, and the MCP tool blocks (schemas loaded per tool). */
    async library(ctx: OrgContext) {
        const visible = new Set((await this.toolPermissions.visibleTools(ctx)).map(({ tool }) => tool.name));
        const blocks = BLOCK_CATALOG.map(({ executor, ports, ...b }) => {
            const tool = executor.type === 'mcp' ? this.mcp.get(executor.tool) : undefined;
            const required = [b.required_permission, tool?.permission].filter(Boolean) as string[];
            return {
                ...b,
                ports: typeof ports === 'function' ? null : ports,
                dynamic_ports: typeof ports === 'function',
                executor: executor.type,
                tool: executor.type === 'mcp' ? executor.tool : null,
                available: executor.type === 'builtin' || !!tool,
                is_destructive: !!b.is_destructive || !!b.is_customer_facing || !!tool?.sensitive,
                required_permissions: [...new Set(required)],
                can_use: required.every((p) => ctx.can(p)),
                module_enabled: ctx.effective.modules.includes(b.module),
            };
        });
        const tools = this.mcp.all()
            .filter((t) => ctx.effective.modules.includes(t.module))
            .map((t) => ({
                key: `${TOOL_BLOCK_PREFIX}${t.name}`,
                tool: t.name,
                name: toolTitle(t.name),
                description: t.description,
                module: t.module,
                permission: t.permission,
                read_only: isReadOnlyTool(t),
                is_destructive: !!t.sensitive,
                can_use: holdsToolPermission(ctx, t) && visible.has(t.name),
            }))
            .sort((a, b) => a.tool.localeCompare(b.tool));
        const filters = Object.entries(TEMPLATE_FILTERS).map(([name, f]) => ({ name, help: f.help }));
        return { blocks, tools, filters, lookups: Object.keys(LOOKUPS) };
    }

    /**
     * The catalog as AI agents and MCP clients read it (automation_catalog_read). The full library (every MCP tool with its
     * description) is far larger than one tool result, so it comes in sections: without one, the built-in blocks with
     * their input keys and value shapes plus a one-line list of triggers; `triggers` and `tools` give details, narrowed by
     * `search` / `module`.
     */
    async agentCatalog(
        ctx: OrgContext,
        triggers: { key: string; name: string; description: string; kind: string; module: string; entity_type?: string; fields?: { path: string; type: string }[]; can_use: boolean; module_enabled: boolean; source?: string }[],
        query: { section?: 'blocks' | 'triggers' | 'tools'; search?: string; module?: string },
    ) {
        const q = query.search?.trim().toLowerCase();
        const matches = (...texts: (string | undefined)[]) => !q || texts.some((t) => t?.toLowerCase().includes(q));
        const usableTriggers = triggers.filter((t) => t.module_enabled && (!query.module || t.module === query.module) && matches(t.key, t.name));
        if (query.section === 'triggers') {
            // Keyed objects, not lists: the assistant shortens long lists in tool results.
            return {
                triggers: Object.fromEntries(usableTriggers.map((t) => [t.key, {
                    name: t.name, description: t.description, kind: t.kind, entity_type: t.entity_type, can_use: t.can_use,
                    payload_fields: t.fields?.map((f) => `event.payload.${f.path} (${f.type})`),
                }])),
            };
        }
        if (query.section === 'tools') {
            const visible = new Set((await this.toolPermissions.visibleTools(ctx)).map(({ tool }) => tool.name));
            const tools = this.mcp.all()
                .filter((t) => ctx.effective.modules.includes(t.module) && (!query.module || t.module === query.module) && matches(t.name, t.description))
                .sort((a, b) => a.name.localeCompare(b.name));
            return {
                note: 'Use a tool as a block with node type tool.<name>; its inputs are the tool\'s arguments (automation_blocks_tool_get gives the schema).',
                total: tools.length,
                tools: Object.fromEntries(tools.slice(0, 60).map((t) => [`${TOOL_BLOCK_PREFIX}${t.name}`, `${t.description.length > 160 ? `${t.description.slice(0, 160)}…` : t.description}${holdsToolPermission(ctx, t) && visible.has(t.name) ? '' : ' (you cannot use it)'}`])),
                ...(tools.length > 60 ? { more: `${tools.length - 60} more: narrow with search or module` } : {}),
            };
        }
        const blocks = BLOCK_CATALOG
            .filter((b) => ctx.effective.modules.includes(b.module) && (!query.module || b.module === query.module) && matches(b.key, b.name, b.description))
            .map((b): [string, Record<string, unknown>] => [b.key, this.agentBlock(ctx, b)]);
        return {
            how_to: 'Node type = a key of blocks. Put the values in node.inputs under the input keys (not the labels shown in the builder), shaped as input_types says. Templates: {{event.payload.x}}, {{event.entity_id}}, {{steps.<node id>.output.<key>}}, {{item}} in loops, filters {{x | name:arg}}. Edges leave a block from one of its ports (source_port). Any MCP tool is also a block: section "tools".',
            input_types: FIELD_VALUE_SHAPES,
            blocks: Object.fromEntries(blocks),
            ...(query.section === 'blocks' ? {} : {
                triggers: Object.fromEntries(usableTriggers.filter((t) => t.can_use && t.source !== 'discovered').map((t) => [t.key, `${t.name} (${t.kind}${t.entity_type ? `, ${t.entity_type}` : ''})`])),
                triggers_note: 'Section "triggers" (with search) gives payload fields, and event keys seen on this organization that are not in the catalog.',
            }),
            filters: Object.keys(TEMPLATE_FILTERS),
        };
    }

    /** One built-in or curated block as agents read it: ports, input keys, value types, defaults. */
    private agentBlock(ctx: OrgContext, b: BlockDefinition): Record<string, unknown> {
        const tool = b.executor.type === 'mcp' ? this.mcp.get(b.executor.tool) : undefined;
        const required = [b.required_permission, tool?.permission].filter(Boolean) as string[];
        return {
            name: b.name,
            description: b.description,
            ports: typeof b.ports === 'function' ? 'case:<case key> for each case, and default' : b.ports,
            inputs: b.fields.map((f) => ({
                key: f.key,
                type: f.type === 'select' && f.options?.length ? `one of ${f.options.map((o) => o.id).join(', ')}` : f.type,
                ...(f.required ? { required: true } : {}),
                ...(f.default !== undefined ? { default: f.default } : {}),
                ...(f.record ? { record: f.record } : {}),
                ...(f.show_when ? { only_when: `${f.show_when.key} is ${f.show_when.values.join(' or ')}` } : {}),
                ...(f.help ? { help: f.help } : {}),
            })),
            ...(b.output_example ? { output: Object.keys(b.output_example) } : {}),
            ...(required.length && !required.every((p) => ctx.can(p)) ? { can_use: false } : {}),
            ...(b.is_destructive || b.is_customer_facing || tool?.sensitive ? { destructive: true } : {}),
        };
    }

    /**
     * Inputs of one block for agents (automation_blocks_tool_get): a built-in or curated block type (human.task), or an
     * MCP tool as a block (tool.<name>, or the bare tool name) with its JSON schema.
     */
    blockDetail(ctx: OrgContext, name: string) {
        const key = name.trim();
        const builtin = BLOCK_BY_KEY.get(key);
        if (builtin) return { type: builtin.key, ...this.agentBlock(ctx, builtin), input_types: FIELD_VALUE_SHAPES };
        const toolName = key.startsWith(TOOL_BLOCK_PREFIX) ? key.slice(TOOL_BLOCK_PREFIX.length) : key;
        if (!this.mcp.get(toolName)) {
            throw new NotFoundException({ message: `No block "${key}". Built-in block types: ${BLOCK_CATALOG.map((b) => b.key).join(', ')}. MCP tools are blocks as tool.<name> (automation_catalog_read with section "tools").`, code: 'block_not_found' });
        }
        return this.toolDetail(ctx, toolName);
    }

    /** One tool block with its input schema and field hints (record / member pickers guessed from field names). */
    toolDetail(ctx: OrgContext, name: string) {
        const tool = this.mcp.get(name);
        if (!tool || !ctx.effective.modules.includes(tool.module)) throw new NotFoundException({ message: 'Tool not found', code: 'tool_not_found' });
        const schema = this.mcp.jsonSchema(tool) as { properties?: Record<string, unknown>; required?: string[] };
        const hints: Record<string, { record?: string; member?: boolean; members?: boolean }> = {};
        for (const key of Object.keys(schema.properties ?? {})) {
            if (FIELD_RECORDS[key]) hints[key] = { record: FIELD_RECORDS[key] };
            else if (key === 'id') {
                const resource = name.split('_')[1] ?? '';
                const kind = Object.entries(FIELD_RECORDS).find(([, v]) => resource.startsWith(v))?.[1];
                if (kind) hints[key] = { record: kind };
            } else if (FIELD_MEMBER_LISTS.test(key)) hints[key] = { members: true };
            else if (FIELD_MEMBERS.test(key)) hints[key] = { member: true };
        }
        return {
            key: `${TOOL_BLOCK_PREFIX}${tool.name}`,
            tool: tool.name,
            name: toolTitle(tool.name),
            description: tool.description,
            module: tool.module,
            permission: tool.permission,
            read_only: isReadOnlyTool(tool),
            is_destructive: !!tool.sensitive,
            can_use: holdsToolPermission(ctx, tool),
            input_schema: schema,
            hints,
        };
    }

    /** Record picker search: runs the kind's list tool as the caller (their permissions and scope apply). */
    async lookup(ctx: OrgContext, kind: string, search?: string, id?: string) {
        const cfg = LOOKUPS[kind];
        if (!cfg) throw new BadRequestException({ message: `Unknown record kind "${kind}"`, code: 'lookup_unknown' });
        const tool = this.mcp.get(cfg.tool);
        if (!tool) return { data: [] };
        if (!holdsToolPermission(ctx, tool) || !ctx.effective.modules.includes(tool.module)) {
            throw new ForbiddenException({ message: `Picking a ${kind} needs ${tool.permission}`, code: 'permission_denied' });
        }
        const args = tool.input.safeParse({ search: search || undefined, limit: 20, ...(id ? { ids: [id] } : {}) });
        const parsed = args.success ? args.data : tool.input.safeParse({ search: search || undefined }).data ?? {};
        const result = (await tool.handler(ctx, parsed)) as { data?: unknown[]; items?: unknown[] } | unknown[];
        const rows = (Array.isArray(result) ? result : result?.data ?? result?.items ?? []) as Record<string, unknown>[];
        return { data: rows.filter((r) => r && r.id).map((r) => ({ id: String(r.id), label: cfg.label(r), hint: cfg.hint?.(r) ?? null })) };
    }

    portsOf(type: string, inputs: Record<string, unknown>) {
        const block = this.resolve(type);
        return block ? portsOf(block.def, inputs) : [];
    }
}
