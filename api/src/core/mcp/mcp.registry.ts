import { Injectable } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

export interface McpTool<S extends z.ZodTypeAny = z.ZodTypeAny> {
    /** `<module>_<resource>_<action>`, e.g. `crm_deals_update`. */
    name: string;
    description: string;
    /** Permission key checked by the central authorization service before the handler runs. */
    permission: string;
    /**
     * Any one of these keys also opens the tool, and the handler narrows what the caller may do. Example: an app's
     * trash tools open for every `*.delete` key of the app and for its `*.trash.manage` key. `permission` stays the
     * key shown in the call log.
     */
    any_permissions?: string[];
    module: ModuleKey;
    /** Same zod schema the REST endpoint uses (or a thin wrapper of it). */
    input: S;
    /** Deletes, sends, payments, approvals, permission changes: an AI agent needs human confirmation. */
    sensitive?: boolean;
    /** Resource type for the call log (e.g. `crm_deal`). */
    resource_type?: string;
    /** Only reads data. Derived from the tool name's verb when omitted (see `isReadOnlyTool`); set it to override. */
    read_only?: boolean;
    handler: (ctx: OrgContext, args: z.infer<S>) => Promise<unknown>;
}

/** One readable MCP resource (`resources/list`). */
export interface McpResource {
    uri: string;
    name: string;
    title?: string;
    description?: string;
    mimeType: string;
}

/**
 * A source of MCP resources (e.g. the Guide registers `guide://` articles). `permission` gates the whole provider like a
 * tool's permission; `read` returns null when the URI is not one of its resources.
 */
export interface McpResourceProvider {
    scheme: string;
    permission: string;
    list(ctx: OrgContext): McpResource[];
    read(ctx: OrgContext, uri: string): { uri: string; mimeType: string; text: string } | null;
}

/** Last name segments (`<module>_<resource>_<verb>`) of tools that only read data. */
const READ_VERBS = new Set([
    'list', 'get', 'read', 'search', 'lookup', 'preview', 'preflight', 'stats', 'summary', 'counts', 'overview', 'browse', 'tree',
    'board', 'current', 'week', 'utilization', 'fields', 'activity', 'usage', 'url', 'resolve', 'suggest', 'simulate', 'thread',
    'approvals', 'requests', 'reports', 'setup',
]);
/** Second-to-last segments that turn a read verb into a write (`…_mark_read`). */
const WRITE_QUALIFIERS = new Set(['mark']);

/** Whether a tool only reads data (MCP `readOnlyHint`, the read / write filter in Admin → MCP). */
export function isReadOnlyTool(tool: Pick<McpTool, 'name' | 'read_only'>): boolean {
    if (tool.read_only !== undefined) return tool.read_only;
    const parts = tool.name.split('_');
    return READ_VERBS.has(parts[parts.length - 1]) && !WRITE_QUALIFIERS.has(parts[parts.length - 2]);
}

/** Whether the caller holds the tool's permission or one of its `any_permissions`. The module check is separate. */
export function holdsToolPermission(ctx: OrgContext, tool: Pick<McpTool, 'permission' | 'any_permissions'>): boolean {
    return ctx.can(tool.permission) || !!tool.any_permissions?.some((k) => ctx.can(k));
}

/**
 * Registry of MCP tools. Feature modules register their tools in `onModuleInit` and call the same service
 * methods as their REST controllers (roles-and-permissions rule §5).
 */
@Injectable()
export class McpRegistry {
    private readonly tools = new Map<string, McpTool>();
    private readonly resourceProviders: McpResourceProvider[] = [];

    registerResources(provider: McpResourceProvider) {
        if (this.resourceProviders.some((p) => p.scheme === provider.scheme)) throw new Error(`MCP resource scheme ${provider.scheme} registered twice`);
        this.resourceProviders.push(provider);
    }

    /** Resource providers whose permission the caller holds. */
    resourcesFor(ctx: OrgContext): McpResourceProvider[] {
        return this.resourceProviders.filter((p) => ctx.can(p.permission));
    }

    register<S extends z.ZodTypeAny>(tool: McpTool<S>) {
        if (this.tools.has(tool.name)) throw new Error(`MCP tool ${tool.name} registered twice`);
        this.tools.set(tool.name, tool as unknown as McpTool);
    }

    registerMany(tools: McpTool<any>[]) {
        tools.forEach((t) => this.register(t));
    }

    get(name: string): McpTool | undefined {
        return this.tools.get(name);
    }

    /** Only tools whose permission the caller holds (and whose module is enabled). */
    listFor(ctx: OrgContext): McpTool[] {
        return [...this.tools.values()].filter((t) => holdsToolPermission(ctx, t) && ctx.effective.modules.includes(t.module));
    }

    all(): McpTool[] {
        return [...this.tools.values()];
    }

    jsonSchema(tool: McpTool) {
        try {
            const schema = z.toJSONSchema(tool.input, { unrepresentable: 'any' }) as Record<string, unknown>;
            delete schema.$schema;
            return schema;
        } catch {
            return { type: 'object' };
        }
    }
}
