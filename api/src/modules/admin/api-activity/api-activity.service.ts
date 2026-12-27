import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessChannel, ApiCallStatus, ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { McpService } from '@/core/mcp/mcp.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { ApiCallQuery } from './dto/api-call-query.schema';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';

const MODULE = ModuleKey.ADMINISTRATION;

/**
 * Agent & API activity (01 §75, §136): every call made outside the web app — MCP tool calls and REST requests by API
 * keys, service accounts and user tokens used from scripts — plus the human confirmation step for sensitive MCP tools
 * called by agents.
 * Confirming re-runs the tool AS THE ORIGINAL CALLER (service account / API key, narrowed by its scopes) with the
 * arguments saved when the call was parked; the confirmer must hold the tool's permission themselves.
 */
@Injectable()
export class ApiActivityService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        private readonly mcp: McpService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
    ) { }

    async findAll(ctx: OrgContext, query: ApiCallQuery) {
        const actor: Prisma.ApiCallWhereInput | undefined =
            query.actor === 'service_account' ? { service_account_id: { not: null } }
                : query.actor === 'api_key' ? { api_key_id: { not: null } }
                    : query.actor === 'member' ? { service_account_id: null, api_key_id: null, actor_membership_id: { not: null } }
                        : query.actor === 'scim' ? { scim_token_id: { not: null } }
                            : undefined;
        const where: Prisma.ApiCallWhereInput = {
            organization_id: ctx.organization_id,
            ...(query.channel && { channel: query.channel }),
            ...(query.status && { status: query.status }),
            ...actor,
            ...(query.operation && { operation: query.operation }),
            ...(query.service_account_id && { service_account_id: query.service_account_id }),
            ...(query.api_key_id && { api_key_id: query.api_key_id }),
            ...(query.search && { OR: [{ operation: { contains: query.search, mode: 'insensitive' } }, { client_name: { contains: query.search, mode: 'insensitive' } }] }),
            ...((query.from || query.to) && { created_at: { ...(query.from && { gte: query.from }), ...(query.to && { lte: query.to }) } }),
        };
        const [items, total, awaiting, counts] = await Promise.all([
            this.prisma.apiCall.findMany({
                where,
                ...skipTake(query),
                orderBy: orderBy(query, ['created_at', 'duration_ms'], 'created_at'),
                include: {
                    service_account: { select: { id: true, name: true } },
                    api_key: { select: { id: true, name: true, key_prefix: true } },
                },
            }),
            this.prisma.apiCall.count({ where }),
            this.prisma.apiCall.count({ where: { organization_id: ctx.organization_id, status: ApiCallStatus.AWAITING_CONFIRMATION } }),
            // Calls per channel in the last 24 hours (header stats).
            this.prisma.apiCall.groupBy({ by: ['channel'], where: { organization_id: ctx.organization_id, created_at: { gte: new Date(Date.now() - 86_400_000) } }, _count: { _all: true } }),
        ]);
        const last24h = Object.fromEntries([AccessChannel.MCP, AccessChannel.ASSISTANT, AccessChannel.API].map((c) => [c, counts.find((x) => x.channel === c)?._count._all ?? 0]));
        const memberIds = [...new Set(items.flatMap((i) => [i.actor_membership_id, i.confirmed_by_membership_id]).filter(Boolean) as string[])];
        const members = memberIds.length
            ? await this.prisma.membership.findMany({ where: { id: { in: memberIds }, organization_id: ctx.organization_id }, select: { id: true, user: { select: USER_SUMMARY_SELECT } } })
            : [];
        const name = (id: string | null) => (id ? members.find((m) => m.id === id)?.user ?? null : null);
        // SCIM calls (01 §68) name the token used; tokens are plain ids on ApiCall, so they are looked up here.
        const scimIds = [...new Set(items.map((i) => i.scim_token_id).filter(Boolean) as string[])];
        const scimTokens = scimIds.length ? await this.prisma.scimToken.findMany({ where: { id: { in: scimIds }, organization_id: ctx.organization_id }, select: { id: true, name: true, token_prefix: true } }) : [];
        const data = items.map((i) => ({
            ...i,
            actor_member: name(i.actor_membership_id),
            confirmed_by: name(i.confirmed_by_membership_id),
            scim_token: i.scim_token_id ? (scimTokens.find((t) => t.id === i.scim_token_id) ?? null) : null,
            can_decide: i.status === ApiCallStatus.AWAITING_CONFIRMATION && (!i.permission_key || ctx.can(i.permission_key)),
        }));
        return { ...paginate(data, total, query), awaiting_confirmation: awaiting, last_24h: last24h };
    }

    private async pending(ctx: OrgContext, id: string) {
        const call = await this.prisma.apiCall.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!call) throw new NotFoundException({ message: 'Call not found', code: 'api_call_not_found' });
        if (call.status !== ApiCallStatus.AWAITING_CONFIRMATION) {
            throw new ConflictException({ message: `This call is ${call.status.toLowerCase().replace('_', ' ')}`, code: 'api_call_not_pending' });
        }
        if (call.permission_key && !ctx.can(call.permission_key)) {
            throw new ForbiddenException({ message: `Only someone holding ${call.permission_key} can decide this call`, code: 'permission_denied', permissions: [call.permission_key] });
        }
        return call;
    }

    async confirm(ctx: OrgContext, id: string) {
        const call = await this.pending(ctx, id);
        const args = await this.redis.get<Record<string, unknown>>(McpService.pendingArgsKey(id));
        if (!args) {
            await this.prisma.apiCall.update({ where: { id }, data: { status: ApiCallStatus.EXPIRED, error_code: 'arguments_expired' } });
            throw new ConflictException({ message: 'The call expired before it was confirmed. Ask the agent to run it again.', code: 'api_call_expired' });
        }
        // Rebuild the ORIGINAL caller's context — never the confirmer's, so the agent cannot gain the confirmer's access.
        const actor = await this.authorization.contextFor({
            organization_id: ctx.organization_id,
            membership_id: call.service_account_id ? null : call.actor_membership_id,
            service_account_id: call.service_account_id,
            channel: 'mcp',
        });
        if (call.api_key_id) {
            const key = await this.prisma.apiKey.findFirst({ where: { id: call.api_key_id, organization_id: ctx.organization_id }, select: { scopes: true, revoked_at: true } });
            if (!key || key.revoked_at) throw new ConflictException({ message: 'The API key used for this call was revoked', code: 'api_key_revoked' });
            actor.api_key_id = call.api_key_id;
            actor.effective = this.authorization.narrowByScopes(actor.effective, key.scopes);
        }
        await this.prisma.apiCall.update({ where: { id }, data: { confirmed_by_membership_id: ctx.membership_id, confirmed_at: new Date() } });
        const result = await this.mcp.callTool(actor, call.operation, args, call.client_name ?? undefined, { call_id: id, confirmed_by_membership_id: ctx.membership_id });
        await this.redis.del(McpService.pendingArgsKey(id));
        await this.audit.record(ctx, 'mcp_call.confirmed', { resource_type: 'api_call', resource_id: id, metadata: { tool_name: call.operation, service_account_id: call.service_account_id, api_key_id: call.api_key_id } });
        this.events.publish(ctx, { event_key: 'organizations.mcp_call.confirmed', module: MODULE, entity_kind: 'api_call', entity_id: id, payload: { tool_name: call.operation } });
        const updated = await this.prisma.apiCall.findUnique({ where: { id } });
        return { call: updated, result };
    }

    async reject(ctx: OrgContext, id: string) {
        const call = await this.pending(ctx, id);
        const updated = await this.prisma.apiCall.update({ where: { id }, data: { status: ApiCallStatus.REJECTED, rejected_at: new Date(), confirmed_by_membership_id: ctx.membership_id } });
        await this.redis.del(McpService.pendingArgsKey(id));
        await this.audit.record(ctx, 'mcp_call.rejected', { resource_type: 'api_call', resource_id: id, metadata: { tool_name: call.operation, service_account_id: call.service_account_id, api_key_id: call.api_key_id } });
        this.events.publish(ctx, { event_key: 'organizations.mcp_call.rejected', module: MODULE, entity_kind: 'api_call', entity_id: id, payload: { tool_name: call.operation } });
        return updated;
    }
}
