import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { McpToolMode } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { McpRegistry, McpTool, isReadOnlyTool } from './mcp.registry';

/** Strictness order: the effective mode is the strictest of the organization policy and the member's choice. */
const RANK: Record<McpToolMode, number> = { ALLOW: 0, ASK: 1, BLOCK: 2 };
const strictest = (a: McpToolMode, b: McpToolMode) => (RANK[a] >= RANK[b] ? a : b);

/** The organization policy and (for a member's own agents) the member's modes, loaded once per request or call. */
export interface McpToolModes {
    policy: Map<string, McpToolMode>;
    mine: Map<string, McpToolMode>;
    /** Whether the member's own modes apply (a member's AI agent), or only the organization policy (service account, API key, automation). */
    member: boolean;
}

export interface EffectiveToolMode {
    /** What happens when the caller runs the tool now. Read-only tools are always ALLOW. */
    mode: McpToolMode;
    /** The loosest mode the member may choose (BLOCK: the organization blocked it; ASK: org policy or sensitive). */
    max: McpToolMode;
    /** Why the member cannot choose a looser mode (null when every mode is open). */
    locked_by: 'organization_block' | 'organization_ask' | 'sensitive' | null;
    org_mode: McpToolMode | null;
    member_mode: McpToolMode | null;
}

/** One write tool as the permission lists show it. */
export interface McpToolDescription {
    name: string;
    title: string;
    description: string;
    module: string;
    permission: string;
    sensitive: boolean;
}

/** First sentence of a tool description (card title / list label). */
export function mcpToolTitle(tool: McpTool) {
    const first = tool.description.split(/(?<=\.)\s/)[0].replace(/\.$/, '');
    return first.length > 90 ? `${first.slice(0, 87)}…` : first;
}

/**
 * A member's own modes apply only when the member's AI agent calls: an OAuth-connected MCP client (channel `mcp`) or the
 * in-app assistant (`assistant`). Service accounts, API keys (also a member's own) and automations follow the
 * organization policy only.
 */
export const memberModesApply = (ctx: OrgContext) =>
    !!ctx.membership_id && !ctx.service_account_id && !ctx.api_key_id && (ctx.channel === 'mcp' || ctx.channel === 'assistant');

/**
 * Per-tool permissions of MCP tools that change data (01 §75), for EVERY caller channel: Always allow (ALLOW) · Ask (ASK)
 * · Never (BLOCK). Two levels — the organization policy (organizations.mcp_tools.manage) and each member's own choice for
 * all their AI agents (self-service) — and the effective mode is the strictest of both. Sensitive tools are never ALLOW.
 *
 *   caller                                   no policy row                     policy ASK          policy BLOCK
 *   member's agent (OAuth client, assistant) member's mode (default ASK)       ASK (no ALLOW)      BLOCK
 *   service account / API key (via MCP)      ASK if sensitive, else ALLOW      ASK (parked)        BLOCK
 *   automation `mcp.tool` step               runs (its own approval steps)     runs                BLOCK
 *
 * Enforced by McpService (tools/list + callTool) and the automation engine; read by the assistant. Deliberately REST only,
 * never MCP tools: an AI agent must not be able to widen its own permissions.
 */
@Injectable()
export class McpToolPermissionsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: McpRegistry,
        private readonly audit: AuditService,
    ) { }

    // --- Evaluation (tools/list, every tool call) ----------------------------------------------------------------------

    /** `member` defaults to whether the caller is a member's AI agent (memberModesApply); the member's own settings pass true. */
    async modes(ctx: OrgContext, member = memberModesApply(ctx)): Promise<McpToolModes> {
        const [policy, mine] = await Promise.all([
            this.prisma.mcpToolPolicy.findMany({ where: { organization_id: ctx.organization_id }, select: { tool_name: true, mode: true } }),
            member && ctx.membership_id
                ? this.prisma.mcpToolPermission.findMany({ where: { organization_id: ctx.organization_id, membership_id: ctx.membership_id }, select: { tool_name: true, mode: true } })
                : [],
        ]);
        const entries = (rows: { tool_name: string; mode: McpToolMode }[]) => new Map(rows.map((r) => [r.tool_name, r.mode] as const));
        return { policy: entries(policy), mine: entries(mine), member: member && !!ctx.membership_id };
    }

    effective(tool: McpTool, modes: McpToolModes): EffectiveToolMode {
        const org_mode = modes.policy.get(tool.name) ?? null;
        const member_mode = modes.member ? modes.mine.get(tool.name) ?? null : null;
        if (isReadOnlyTool(tool)) return { mode: 'ALLOW', max: 'ALLOW', locked_by: null, org_mode, member_mode };
        const max: McpToolMode = org_mode === 'BLOCK' ? 'BLOCK' : org_mode === 'ASK' || tool.sensitive ? 'ASK' : 'ALLOW';
        const locked_by = org_mode === 'BLOCK' ? 'organization_block' : org_mode === 'ASK' ? 'organization_ask' : tool.sensitive ? 'sensitive' : null;
        // A member's agent asks by default; a service account / API key asks only where the policy or sensitivity says so.
        const mode = modes.member ? strictest(max, member_mode ?? 'ASK') : max;
        return { mode, max, locked_by, org_mode, member_mode };
    }

    /** The caller's tools (McpRegistry.listFor) without the ones set to Never, with their effective mode. */
    async visibleTools(ctx: OrgContext) {
        const modes = await this.modes(ctx);
        return this.registry.listFor(ctx)
            .map((tool) => ({ tool, ...this.effective(tool, modes) }))
            .filter((t) => t.mode !== 'BLOCK');
    }

    /** Message for a blocked call (MCP clients and the assistant show it to the model). */
    blockedMessage(toolName: string, eff: EffectiveToolMode) {
        return eff.org_mode === 'BLOCK'
            ? `Blocked: the organization does not allow AI agents to run "${toolName}" (nothing was run). Do not retry it or look for a workaround. Tell the user an administrator blocked this action for AI agents (Admin → MCP tool permissions) and that they can do it themselves in the app.`
            : `Blocked: the user set "${toolName}" to Never for their AI agents (nothing was run). Do not retry it or look for a workaround. Tell the user, and that they can change it in Settings → MCP clients → Tool permissions (or the assistant's settings icon), or do it themselves in the app.`;
    }

    // --- Member level ("my" permissions, for all my AI agents) ----------------------------------------------------------

    /** The member's write tools (those they may use) with their mode, grouped by module in the UI. */
    async listMine(ctx: OrgContext) {
        this.requireMember(ctx);
        const modes = await this.modes(ctx, true);
        const items = this.registry.listFor(ctx)
            .filter((t) => !isReadOnlyTool(t))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((t) => ({ ...this.describe(t), ...this.effective(t, modes) }));
        return { items };
    }

    async setMine(ctx: OrgContext, toolName: string, mode: McpToolMode) {
        const membership_id = this.requireMember(ctx);
        const tool = this.writeTool(toolName, this.registry.listFor(ctx).find((t) => t.name === toolName));
        const eff = this.effective(tool, await this.modes(ctx, true));
        if (mode === 'ALLOW' && tool.sensitive) {
            throw new BadRequestException({ message: 'Sensitive actions always ask before they run. Choose Ask or Never.', code: 'mcp_tool_sensitive' });
        }
        if (mode === 'ALLOW' && eff.max !== 'ALLOW') {
            throw new ForbiddenException({ message: eff.max === 'BLOCK' ? 'Your organization blocked this action for AI agents.' : 'Your organization requires confirmation for this action every time.', code: 'mcp_tool_locked' });
        }
        const where = { organization_id_membership_id_tool_name: { organization_id: ctx.organization_id, membership_id, tool_name: tool.name } };
        const before = await this.prisma.mcpToolPermission.findUnique({ where });
        // ASK is the default: no row.
        const row = mode === 'ASK'
            ? (before ? await this.prisma.mcpToolPermission.delete({ where }) : null)
            : await this.prisma.mcpToolPermission.upsert({ where, create: { organization_id: ctx.organization_id, membership_id, tool_name: tool.name, mode }, update: { mode } });
        await this.changed(ctx, 'member', tool.name, before?.mode ?? null, mode === 'ASK' ? null : mode, row?.id ?? before?.id ?? null);
        return { ...this.describe(tool), ...this.effective(tool, await this.modes(ctx, true)) };
    }

    async resetMine(ctx: OrgContext, toolName: string) {
        return this.setMine(ctx, toolName, 'ASK');
    }

    /**
     * Bulk: one mode for many tools at once (all tools, or one module). A tool that cannot take the mode (Always allow on a
     * sensitive tool or one the organization locked) gets the loosest mode it may have instead, so "allow all" never fails
     * on a single locked tool. Unknown and read-only names are refused as a whole.
     */
    async setMineBulk(ctx: OrgContext, toolNames: string[], mode: McpToolMode): Promise<{ items: (McpToolDescription & EffectiveToolMode)[]; changed: number; limited: number }> {
        const membership_id = this.requireMember(ctx);
        const available = new Map(this.registry.listFor(ctx).map((t) => [t.name, t] as const));
        const tools = [...new Set(toolNames)].map((n) => this.writeTool(n, available.get(n)));
        const modes = await this.modes(ctx, true);
        let changed = 0;
        let limited = 0;
        const changes: { tool: string; old: McpToolMode | null; next: McpToolMode | null }[] = [];
        await this.prisma.$transaction(async (tx) => {
            for (const tool of tools) {
                const eff = this.effective(tool, modes);
                const target = strictest(mode, eff.max);
                if (target !== mode) limited++;
                const next = target === 'ASK' ? null : target;
                const old = modes.mine.get(tool.name) ?? null;
                if (old === next) continue;
                const where = { organization_id_membership_id_tool_name: { organization_id: ctx.organization_id, membership_id, tool_name: tool.name } };
                if (next === null) await tx.mcpToolPermission.delete({ where });
                else await tx.mcpToolPermission.upsert({ where, create: { organization_id: ctx.organization_id, membership_id, tool_name: tool.name, mode: next }, update: { mode: next } });
                changes.push({ tool: tool.name, old, next });
                changed++;
            }
        });
        for (const c of changes) await this.changed(ctx, 'member', c.tool, c.old, c.next, null);
        const after = await this.modes(ctx, true);
        return { items: tools.map((t) => ({ ...this.describe(t), ...this.effective(t, after) })), changed, limited };
    }

    // --- Organization level (policy) -----------------------------------------------------------------------------------

    /** Every write tool of the organization's enabled modules with its policy and how many members set it to Always allow. */
    async listPolicy(ctx: OrgContext) {
        const [policy, allows] = await Promise.all([
            this.prisma.mcpToolPolicy.findMany({ where: { organization_id: ctx.organization_id } }),
            this.prisma.mcpToolPermission.groupBy({ by: ['tool_name'], where: { organization_id: ctx.organization_id, mode: 'ALLOW' }, _count: { _all: true } }),
        ]);
        const byName = new Map(policy.map((p) => [p.tool_name, p]));
        const allowCount = new Map(allows.map((a) => [a.tool_name, a._count._all]));
        const items = this.registry.all()
            .filter((t) => !isReadOnlyTool(t) && ctx.effective.modules.includes(t.module))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((t) => ({
                ...this.describe(t),
                org_mode: byName.get(t.name)?.mode ?? null,
                updated_at: byName.get(t.name)?.updated_at ?? null,
                members_allowing: t.sensitive ? 0 : allowCount.get(t.name) ?? 0,
            }));
        return { items };
    }

    async setPolicy(ctx: OrgContext, toolName: string, mode: 'ASK' | 'BLOCK') {
        const tool = this.writeTool(toolName, this.registry.get(toolName));
        const where = { organization_id_tool_name: { organization_id: ctx.organization_id, tool_name: tool.name } };
        const before = await this.prisma.mcpToolPolicy.findUnique({ where });
        const row = await this.prisma.mcpToolPolicy.upsert({
            where,
            create: { organization_id: ctx.organization_id, tool_name: tool.name, mode, updated_by_membership_id: ctx.membership_id },
            update: { mode, updated_by_membership_id: ctx.membership_id },
        });
        await this.changed(ctx, 'organization', tool.name, before?.mode ?? null, mode, row.id);
        return { ...this.describe(tool), org_mode: row.mode, updated_at: row.updated_at };
    }

    /** Back to "members choose". */
    async resetPolicy(ctx: OrgContext, toolName: string) {
        const tool = this.writeTool(toolName, this.registry.get(toolName));
        const where = { organization_id_tool_name: { organization_id: ctx.organization_id, tool_name: tool.name } };
        const before = await this.prisma.mcpToolPolicy.findUnique({ where });
        if (before) {
            await this.prisma.mcpToolPolicy.delete({ where });
            await this.changed(ctx, 'organization', tool.name, before.mode, null, before.id);
        }
        return { ...this.describe(tool), org_mode: null, updated_at: null };
    }

    /** Bulk: one policy for many tools at once (all tools, or one module); `null` = members choose. */
    async setPolicyBulk(ctx: OrgContext, toolNames: string[], mode: 'ASK' | 'BLOCK' | null): Promise<{ changed: number }> {
        const tools = [...new Set(toolNames)].map((n) => {
            const tool = this.writeTool(n, this.registry.get(n));
            if (!ctx.effective.modules.includes(tool.module)) throw new NotFoundException({ message: `Tool "${n}" belongs to a module your organization has not enabled`, code: 'mcp_tool_not_found' });
            return tool;
        });
        const names = tools.map((t) => t.name);
        const before = new Map((await this.prisma.mcpToolPolicy.findMany({ where: { organization_id: ctx.organization_id, tool_name: { in: names } } })).map((p) => [p.tool_name, p] as const));
        const changes = names.filter((n) => (before.get(n)?.mode ?? null) !== mode);
        if (!changes.length) return { changed: 0 };
        await this.prisma.$transaction(async (tx) => {
            if (mode === null) {
                await tx.mcpToolPolicy.deleteMany({ where: { organization_id: ctx.organization_id, tool_name: { in: changes } } });
                return;
            }
            for (const tool_name of changes) {
                await tx.mcpToolPolicy.upsert({
                    where: { organization_id_tool_name: { organization_id: ctx.organization_id, tool_name } },
                    create: { organization_id: ctx.organization_id, tool_name, mode, updated_by_membership_id: ctx.membership_id },
                    update: { mode, updated_by_membership_id: ctx.membership_id },
                });
            }
        });
        for (const n of changes) await this.changed(ctx, 'organization', n, before.get(n)?.mode ?? null, mode, before.get(n)?.id ?? null);
        return { changed: changes.length };
    }

    // --- Helpers -------------------------------------------------------------------------------------------------------

    private requireMember(ctx: OrgContext) {
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Tool permissions are set by organization members', code: 'mcp_tool_member_required' });
        return ctx.membership_id;
    }

    private writeTool(name: string, tool: McpTool | undefined) {
        if (!tool) throw new NotFoundException({ message: `Tool "${name}" does not exist or you are not allowed to use it`, code: 'mcp_tool_not_found' });
        if (isReadOnlyTool(tool)) throw new BadRequestException({ message: 'Tools that only read data always run. Only actions that change data have permissions.', code: 'mcp_tool_read_only' });
        return tool;
    }

    private describe(t: McpTool): McpToolDescription {
        return { name: t.name, title: mcpToolTitle(t), description: t.description, module: t.module, permission: t.permission, sensitive: !!t.sensitive };
    }

    private changed(ctx: OrgContext, level: 'member' | 'organization', tool: string, old_mode: McpToolMode | null, new_mode: McpToolMode | null, id: string | null) {
        if (old_mode === new_mode) return;
        return this.audit.record(ctx, 'mcp_tool_permission.changed', { resource_type: 'mcp_tool_permission', resource_id: id, metadata: { level, tool, old_mode, new_mode } });
    }
}
