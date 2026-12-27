import { ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { AccessChannel as DbAccessChannel, ApiCallStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { McpCallContext, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { isReadOnlyTool, McpRegistry } from './mcp.registry';
import { withMediaUrls } from '@/shared/media/media-urls';
import { summarizeInput } from '@/core/api-calls/api-call.utils';

interface JsonRpcRequest {
    jsonrpc: '2.0';
    id?: string | number | null;
    method: string;
    params?: Record<string, any>;
}

/** Protocol revisions this server speaks; the client's requested one is echoed when supported, else the latest. */
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

/**
 * MCP server over streamable HTTP (JSON responses). Runs as the caller's own identity: the member behind an
 * OAuth-connected MCP client, or a service account when an automation step calls a tool. The organization always
 * comes from the credential.
 */
@Injectable()
export class McpService {
    constructor(
        private readonly registry: McpRegistry,
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly redis: RedisService,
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
    async handle(ctx: OrgContext, body: JsonRpcRequest | JsonRpcRequest[], clientName?: string) {
        if (Array.isArray(body)) {
            const answers = (await Promise.all(body.map((b) => this.handleOne(ctx, b, clientName)))).filter((a) => a !== null);
            return answers.length ? answers : null;
        }
        return this.handleOne(ctx, body, clientName);
    }

    private async handleOne(ctx: OrgContext, req: JsonRpcRequest, clientName?: string) {
        const id = req.id ?? null;
        try {
            const result = await this.dispatch(ctx, req, clientName);
            if (req.id === undefined) return null; // notification
            return { jsonrpc: '2.0', id, result };
        } catch (error) {
            const message = error instanceof HttpException ? (error.getResponse() as any)?.message ?? error.message : (error as Error).message;
            return { jsonrpc: '2.0', id, error: { code: error instanceof NotFoundException ? -32601 : -32000, message } };
        }
    }

    private async dispatch(ctx: OrgContext, req: JsonRpcRequest, clientName?: string) {
        switch (req.method) {
            case 'initialize':
                return {
                    protocolVersion: PROTOCOL_VERSIONS.includes(req.params?.protocolVersion) ? req.params.protocolVersion : PROTOCOL_VERSIONS[0],
                    capabilities: { tools: { listChanged: false }, resources: { listChanged: false, subscribe: false } },
                    serverInfo: { name: 'logiqdev-os', version: '1.0.0' },
                    instructions:
                        'Logiqdev OS tools. Every call runs with your own permissions inside your organization. ' +
                        'When the user asks how to do something in Logiqdev OS, or before a multi-step task, search the Guide with help_articles_search and read the article with help_articles_get: ' +
                        'it gives the exact steps, the screens to link (root-relative app paths) and the tools that do the same thing. Guide articles are also resources (guide://articles/<slug>).',
                };
            case 'notifications/initialized':
            case 'ping':
                return {};
            case 'tools/list':
                return {
                    tools: this.registry.listFor(ctx).map((t) => ({
                        name: t.name,
                        description: t.description + (t.sensitive ? ' (Sensitive: requires human confirmation when called by an agent.)' : ''),
                        inputSchema: this.registry.jsonSchema(t),
                        annotations: { readOnlyHint: isReadOnlyTool(t), destructiveHint: !!t.sensitive },
                    })),
                };
            case 'tools/call':
                return this.callTool(ctx, req.params?.name, req.params?.arguments ?? {}, clientName);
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
     * Run one tool. `confirmation` is set when a human confirmed a parked sensitive call: the tool runs as the original
     * caller (`ctx`) and the audit / activity rows also name the confirming member.
     */
    async callTool(
        requestCtx: OrgContext,
        name: string,
        args: Record<string, unknown>,
        clientName?: string,
        confirmation?: { call_id: string; confirmed_by_membership_id: string | null },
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

        if (!ctx.can(tool.permission) || !ctx.effective.modules.includes(tool.module)) {
            this.audit.recordDenied(ctx, [tool.permission], `mcp:${tool.name}`);
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.DENIED, error_code: 'permission_denied', audit_event_id: mcp.audit_event_ids[0] ?? null });
            throw new ForbiddenException(`Missing permission ${tool.permission}`);
        }

        const parsed = tool.input.safeParse(args);
        if (!parsed.success) {
            // Every call leaves one ApiCall row, including calls refused for bad input (rule §5).
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.FAILED, error_code: 'invalid_arguments', duration_ms: Date.now() - started });
            return { isError: true, content: [{ type: 'text', text: `Invalid arguments:\n${z.prettifyError(parsed.error)}` }], _meta: { call_id: mcp.call_id } };
        }

        // Non-human callers need a human to confirm sensitive tools (rule §5).
        if (tool.sensitive && ctx.actor_type === 'SERVICE_ACCOUNT' && !confirmedCallId) {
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
            return {
                content: [{ type: 'text', text: JSON.stringify(result ?? { ok: true }, null, 2).slice(0, 100_000) }],
                structuredContent: (result && typeof result === 'object' && !Array.isArray(result) ? result : { result }) as Record<string, unknown>,
                // ApiCall id of this call (Admin → Agent & API activity); the in-app assistant links its tool cards to it.
                _meta: { call_id: mcp.call_id },
            };
        } catch (error) {
            const code = error instanceof HttpException ? (error.getResponse() as any)?.code ?? String(error.getStatus()) : 'error';
            await this.logCall(confirmedCallId, { ...base, status: ApiCallStatus.FAILED, error_code: String(code).slice(0, 100), duration_ms: Date.now() - started });
            const message = error instanceof HttpException ? (error.getResponse() as any)?.message ?? error.message : (error as Error).message;
            return { isError: true, content: [{ type: 'text', text: Array.isArray(message) ? message.join('; ') : String(message) }], _meta: { call_id: mcp.call_id } };
        }
    }
}
