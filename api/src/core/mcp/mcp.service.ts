import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { AccessChannel as DbAccessChannel, ApiCallStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { McpCallContext, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { holdsToolPermission, isReadOnlyTool, McpRegistry, McpTool, toolAnnotations } from './mcp.registry';
import { compactJson } from '@/shared/utils/tool-results/compact-json';
import { McpToolPermissionsService, memberModesApply } from './mcp-tool-permissions.service';
import { withMediaUrls } from '@/shared/media/media-urls';
import { summarizeInput } from '@/core/api-calls/api-call.utils';
import { JsonRpcRequest, McpConnection } from './interfaces/mcp.interface';

/** Protocol revisions this server speaks; the client's requested one is echoed when supported, else the latest. */
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** Built-in tool of tokens with several organizations (no permission: it lists only the token's own organizations). */
export const MCP_ORGANIZATIONS_TOOL = 'mcp_organizations_list';
/** Tool argument that picks one of the token's organizations; removed before the tool's own input is validated. */
const ORGANIZATION_ARG = 'organization_id';

/**
 * MCP server over streamable HTTP (JSON responses). Runs as the caller's own identity: the member behind an
 * OAuth-connected MCP client, the member chatting with the in-app assistant, or a service account / API key whose
 * parked call a human confirmed. The organization always comes from the credential: an OAuth token that covers several
 * organizations (McpConnection) lets each tool call name one of them in `organization_id`, default first.
 *
 * Tool permissions (McpToolPermissionsService) are enforced here for every channel: BLOCK tools are left out of
 * tools/list and refused; ASK tools carry a confirmation hint (OAuth clients), wait for the approval card (assistant)
 * or wait in Agent & API activity (service accounts / API keys); ALLOW tools run without a hint.
 */
@Injectable()
export class McpService {
    constructor(
        private readonly registry: McpRegistry,
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly redis: RedisService,
        private readonly toolPermissions: McpToolPermissionsService,
    ) { }

    /** Validated arguments of a call waiting for human confirmation (Admin → Agent & API activity re-runs it with them). */
    static pendingArgsKey(callId: string) {
        return `mcp:pending:${callId}`;
    }

    /** Write the call log row; a confirmed re-run updates the waiting row instead of adding a new one. */
    private async logCall(confirmedCallId: string | undefined, data: Prisma.ApiCallUncheckedCreateInput) {
        if (confirmedCallId) {
            const { organization_id: _o, id: _id, ...rest } = data;
            await this.prisma.apiCall.update({ where: { id: confirmedCallId }, data: { ...rest, actor_type: undefined, actor_membership_id: undefined } });
            return;
        }
        await this.prisma.apiCall.create({ data });
    }

    /** Returns null when nothing needs an answer (only notifications): the controller then replies 202 with no body. */
    async handle(ctx: OrgContext, body: JsonRpcRequest | JsonRpcRequest[], clientName?: string, connection?: McpConnection) {
        if (Array.isArray(body)) {
            const answers = (await Promise.all(body.map((b) => this.handleOne(ctx, b, clientName, connection)))).filter((a) => a !== null);
            return answers.length ? answers : null;
        }
        return this.handleOne(ctx, body, clientName, connection);
    }

    private async handleOne(ctx: OrgContext, req: JsonRpcRequest, clientName?: string, connection?: McpConnection) {
        const id = req.id ?? null;
        try {
            const result = await this.dispatch(ctx, req, clientName, connection);
            if (req.id === undefined) return null; // notification
            return { jsonrpc: '2.0', id, result };
        } catch (error) {
            const message = error instanceof HttpException ? (error.getResponse() as any)?.message ?? error.message : (error as Error).message;
            return { jsonrpc: '2.0', id, error: { code: error instanceof NotFoundException ? -32601 : -32000, message } };
        }
    }

    private async dispatch(ctx: OrgContext, req: JsonRpcRequest, clientName?: string, connection?: McpConnection) {
        switch (req.method) {
            case 'initialize':
                return {
                    protocolVersion: PROTOCOL_VERSIONS.includes(req.params?.protocolVersion) ? req.params.protocolVersion : PROTOCOL_VERSIONS[0],
                    capabilities: { tools: { listChanged: false }, resources: { listChanged: false, subscribe: false } },
                    serverInfo: { name: 'logiqdev-os', version: '1.0.0' },
                    instructions:
                        'Logiqdev OS tools. Every call runs with your own permissions inside your organization. ' +
                        'When the user asks how to do something in Logiqdev OS, or before a multi-step task, search the Guide with help_articles_search and read the article with help_articles_get: ' +
                        'it gives the exact steps, the screens to link (root-relative app paths) and the tools that do the same thing. Guide articles are also resources (guide://articles/<slug>).' +
                        (connection ? ' ' + this.connectionInstructions(connection) : ''),
                };
            case 'notifications/initialized':
            case 'ping':
                return {};
            case 'tools/list':
                return { tools: connection ? await this.listToolsAcross(connection) : this.describeTools(await this.toolPermissions.visibleTools(ctx)) };
            case 'tools/call':
                return connection ? this.callToolIn(connection, req.params?.name, req.params?.arguments ?? {}, clientName) : this.callTool(ctx, req.params?.name, req.params?.arguments ?? {}, clientName);
            case 'resources/list':
                return { resources: this.registry.resourcesFor(ctx).flatMap((p) => p.list(ctx)) };
            case 'resources/templates/list':
                return { resourceTemplates: [] };
            case 'resources/read': {
                const uri = String(req.params?.uri ?? '');
                for (const provider of this.registry.resourcesFor(ctx)) {
                    if (!uri.startsWith(`${provider.scheme}://`)) continue;
                    const content = provider.read(ctx, uri);
                    if (content) return { contents: [content] };
                }
                throw new NotFoundException(`Resource ${uri} not found`);
            }
            default:
                throw new NotFoundException(`Method ${req.method} not found`);
        }
    }

    /**
     * Tools as `tools/list` describes them. Tools set to Never (organization policy or the member's own choice) are not
     * passed in at all. Annotations describe the tool itself (spec ToolAnnotations); whether to ask the person first
     * (ASK) is said in the description, and the server enforces it anyway (parked calls for keys, approval cards in the
     * assistant).
     */
    private describeTools(visible: { tool: McpTool; mode: string }[], organizationParam?: Record<string, unknown>) {
        return visible.map(({ tool: t, mode }) => {
            const annotations = toolAnnotations(t);
            const ask = !annotations.readOnlyHint && mode === 'ASK';
            const note = !ask ? '' : t.sensitive
                ? ' (Sensitive: requires human confirmation. Ask the user to confirm before calling it.)'
                : ' (Ask the user to confirm before calling it: their tool permissions require confirmation.)';
            const inputSchema = this.registry.jsonSchema(t);
            if (organizationParam && inputSchema.type === 'object') {
                inputSchema.properties = { ...((inputSchema.properties as Record<string, unknown>) ?? {}), [ORGANIZATION_ARG]: organizationParam };
            }
            return { name: t.name, title: annotations.title, description: t.description + note, inputSchema, annotations };
        });
    }

    /**
     * `tools/list` of a token with several organizations: every tool the member may use in at least one of them (the
     * strictest mode wins for the confirmation note; each call is checked again in its own organization), with an
     * optional `organization_id`, plus the built-in list of the token's organizations.
     */
    private async listToolsAcross(connection: McpConnection) {
        const contexts = await Promise.all(connection.organizations.map((o) => connection.contextIn(o.organization_id)));
        const merged = new Map<string, { tool: McpTool; mode: string }>();
        for (const ctx of contexts) {
            for (const entry of await this.toolPermissions.visibleTools(ctx)) {
                const seen = merged.get(entry.tool.name);
                if (!seen || (seen.mode === 'ALLOW' && entry.mode !== 'ALLOW')) merged.set(entry.tool.name, entry);
            }
        }
        const [first] = connection.organizations;
        const organizationParam = {
            type: 'string',
            format: 'uuid',
            description: `ID of the organization to run this tool in (from ${MCP_ORGANIZATIONS_TOOL}). Omit it to run in the default organization, ${first.organization_name}.`,
        };
        const organizationsTool = {
            name: MCP_ORGANIZATIONS_TOOL,
            title: 'MCP organizations list',
            description:
                'List the organizations this connection can act in: id, name and which one is the default. Pass an id as organization_id to any other tool to run it in that organization; ' +
                'calls without it run in the default organization. To compare or combine figures across organizations, call the same tool once per organization and combine the results yourself (check each organization\'s currency).',
            inputSchema: { type: 'object', properties: {} },
            annotations: { title: 'MCP organizations list', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        };
        return [organizationsTool, ...this.describeTools([...merged.values()], organizationParam)];
    }

    private connectionInstructions(connection: McpConnection) {
        const [first, ...others] = connection.organizations;
        return (
            `This connection can act in ${connection.organizations.length} organizations: ${first.organization_name} (default), ${others.map((o) => o.organization_name).join(', ')}. ` +
            `Every tool takes an optional organization_id (ids from ${MCP_ORGANIZATIONS_TOOL}); without it a call runs in ${first.organization_name}. ` +
            'For figures across organizations, call the tool once per organization and combine the results.'
        );
    }

    /** `tools/call` of a token with several organizations: run the tool in the organization the call names (default first). */
    private async callToolIn(connection: McpConnection, name: string, args: Record<string, unknown>, clientName?: string) {
        if (name === MCP_ORGANIZATIONS_TOOL) {
            const organizations = connection.organizations.map((o, i) => ({ id: o.organization_id, name: o.organization_name, is_default: i === 0 }));
            return { content: [{ type: 'text', text: compactJson({ organizations }) }], structuredContent: { organizations } };
        }
        const { [ORGANIZATION_ARG]: requested, ...rest } = args ?? {};
        const organizationId = typeof requested === 'string' && requested ? requested : connection.organizations[0].organization_id;
        let ctx: OrgContext;
        try {
            ctx = await connection.contextIn(organizationId);
        } catch (error) {
            const message = error instanceof HttpException ? (error.getResponse() as any)?.message ?? error.message : (error as Error).message;
            return { isError: true, content: [{ type: 'text', text: `${message}. Call ${MCP_ORGANIZATIONS_TOOL} for the organizations you can use.` }] };
        }
        const result = await this.callTool(ctx, name, rest, clientName);
        // Denied in the default organization: another organization of the connection may allow it.
        if (requested === undefined && (result as { _meta?: { denied?: boolean } })._meta?.denied) {
            result.content = [{ type: 'text', text: `${result.content[0].text} This ran in the default organization; to run it in another one, pass organization_id (see ${MCP_ORGANIZATIONS_TOOL}).` }];
        }
        return result;
    }

    /**
     * Run one tool. `confirmation` is set when a human confirmed a parked call: the tool runs as the original caller
     * (`ctx`) and the audit / activity rows also name the confirming member. `opts.member_approved`: the member approved
     * this call in the assistant's approval card (no auto-approved event even when the tool is set to Always allow).
     */
    async callTool(
        requestCtx: OrgContext,
        name: string,
        args: Record<string, unknown>,
        clientName?: string,
        confirmation?: { call_id: string; confirmed_by_membership_id: string | null },
        opts?: { member_approved?: boolean },
    ) {
        const tool = this.registry.get(name);
        if (!tool) throw new NotFoundException(`Unknown tool ${name}`);
        const confirmedCallId = confirmation?.call_id;
        const started = Date.now();
        // One context per call (batch requests share the request context): audit and activity rows written by the tool
        // carry the tool, client and call id, and report their ids back for ApiCall.audit_event_id.
        const mcp: McpCallContext = {
            call_id: confirmedCallId ?? randomUUID(),
            tool_name: tool.name,
            client_name: clientName ?? null,
            confirmed_by_membership_id: confirmation?.confirmed_by_membership_id ?? null,
            audit_event_ids: [],
        };
        const ctx: OrgContext = { ...requestCtx, mcp };
        const base = {
            id: mcp.call_id,
            organization_id: ctx.organization_id,
            // The in-app assistant calls tools through this same path (21); its rows carry their own channel.
            channel: ctx.channel === 'assistant' ? DbAccessChannel.ASSISTANT : DbAccessChannel.MCP,
            operation: tool.name,
            permission_key: tool.permission,
            module: tool.module,
            actor_type: ctx.actor_type,
            api_key_id: ctx.api_key_id,
            service_account_id: ctx.service_account_id,
            actor_membership_id: ctx.membership_id,
            oauth_grant_id: ctx.oauth_grant_id ?? null,
            client_name: clientName ?? null,
            resource_type: tool.resource_type ?? null,
            input_summary: (summarizeInput(args) ?? {}) as Prisma.InputJsonValue,
            ip_address: ctx.ip_address ?? null,
            requires_confirmation: !!tool.sensitive,
        };
        const readOnly = isReadOnlyTool(tool);

        if (!holdsToolPermission(ctx, tool) || !ctx.effective.modules.includes(tool.module)) {
            this.audit.recordDenied(ctx, [tool.permission], `mcp:${tool.name}`);
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.DENIED, error_code: 'permission_denied', audit_event_id: mcp.audit_event_ids[0] ?? null });
            // A tool execution error, not a protocol error (spec): the model can tell the person what is missing.
            const why = !ctx.effective.modules.includes(tool.module)
                ? `The ${tool.module} app is not enabled for this organization, so ${tool.name} cannot run. An admin can enable it in Admin → Apps.`
                : `You do not hold the permission ${tool.permission}, which ${tool.name} needs. Ask an admin to grant it; do not retry.`;
            return { isError: true, content: [{ type: 'text', text: why }], _meta: { call_id: mcp.call_id, denied: true } };
        }

        // Tool permissions (organization policy + the member's own choice for their agents), checked on EVERY call,
        // confirmed re-runs included: a tool blocked after a call was parked is still refused.
        const eff = this.toolPermissions.effective(tool, await this.toolPermissions.modes(ctx));
        base.requires_confirmation = !readOnly && eff.mode !== 'ALLOW';
        if (eff.mode === 'BLOCK') {
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.DENIED, error_code: 'tool_blocked', duration_ms: Date.now() - started });
            return { isError: true, content: [{ type: 'text', text: this.toolPermissions.blockedMessage(tool.name, eff) }], _meta: { call_id: mcp.call_id, blocked: true } };
        }

        const parsed = tool.input.safeParse(args);
        if (!parsed.success) {
            // Every call leaves one ApiCall row, including calls refused for bad input (rule §5).
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.FAILED, error_code: 'invalid_arguments', duration_ms: Date.now() - started });
            // Actionable for the model (spec: input validation errors are tool execution errors it can self-correct from).
            const text = `Invalid arguments for ${tool.name} (nothing was run). Fix these and call again:\n${z.prettifyError(parsed.error)}\nExpected input schema: ${JSON.stringify(this.registry.jsonSchema(tool))}`;
            return { isError: true, content: [{ type: 'text', text }], _meta: { call_id: mcp.call_id } };
        }

        // Service accounts and API keys (no member to ask in a chat or client) wait for a human in Agent & API activity
        // whenever the tool's mode is ASK: sensitive tools, or the organization policy "Always ask" (rule §5).
        if (eff.mode === 'ASK' && !readOnly && !memberModesApply(ctx) && !confirmedCallId) {
            const call = await this.prisma.apiCall.create({ data: { ...base, status: ApiCallStatus.AWAITING_CONFIRMATION } });
            await this.redis.set(McpService.pendingArgsKey(call.id), parsed.data, 60 * 60 * 24 * 7);
            return {
                content: [{ type: 'text', text: `This action needs human confirmation. Call id ${call.id} is waiting in Admin → Agent & API activity.` }],
                structuredContent: { status: 'awaiting_confirmation', call_id: call.id },
            };
        }

        try {
            // Same image key → URL swap as HTTP JSON (shared/media/media-urls.ts).
            const result = withMediaUrls(await tool.handler(ctx, parsed.data));
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.SUCCEEDED, duration_ms: Date.now() - started, audit_event_id: mcp.audit_event_ids[0] ?? null });
            await this.recordAutoApproved(ctx, eff.member_mode === 'ALLOW' && eff.mode === 'ALLOW' && !readOnly && !opts?.member_approved);
            return {
                // Compact JSON for the model: long lists are cut with a note when needed, never in the middle of the JSON.
                // structuredContent keeps the full result for clients that process it as data.
                content: [{ type: 'text', text: compactJson(result ?? { ok: true }) }],
                structuredContent: (result && typeof result === 'object' && !Array.isArray(result) ? result : { result }) as Record<string, unknown>,
                // ApiCall id of this call (Admin → Agent & API activity); the in-app assistant links its tool cards to it.
                _meta: { call_id: mcp.call_id },
            };
        } catch (error) {
            const code = error instanceof HttpException ? (error.getResponse() as any)?.code ?? String(error.getStatus()) : 'error';
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.FAILED, error_code: String(code).slice(0, 100), duration_ms: Date.now() - started });
            await this.recordAutoApproved(ctx, eff.member_mode === 'ALLOW' && eff.mode === 'ALLOW' && !readOnly && !opts?.member_approved);
            const message = error instanceof HttpException ? (error.getResponse() as any)?.message ?? error.message : (error as Error).message;
            return { isError: true, content: [{ type: 'text', text: Array.isArray(message) ? message.join('; ') : String(message) }], _meta: { call_id: mcp.call_id } };
        }
    }

    /**
     * A write ran without anyone confirming it because the member set the tool to Always allow (any of their agents:
     * OAuth MCP client or the assistant). Written after the call row so ApiCall.audit_event_id keeps the tool's own event.
     */
    private async recordAutoApproved(ctx: OrgContext, applies: boolean) {
        if (!applies || !ctx.mcp) return;
        await this.audit.record(ctx, 'mcp_tool_call.auto_approved', {
            resource_type: 'api_call',
            resource_id: ctx.mcp.call_id,
            metadata: { tool: ctx.mcp.tool_name, channel: ctx.channel, client_name: ctx.mcp.client_name },
        });
    }
}
