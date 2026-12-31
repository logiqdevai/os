import { Injectable, NotFoundException } from '@nestjs/common';
import { AccessChannel, AuditActorType, AuditOutcome, Prisma } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AUDIT_EVENT_TYPES } from '@/shared/constants/audit-event-types';
import { BaseListQuerySchema, csv, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { USER_SELECT } from '../shared/admin-access.service';

const READ = 'organizations.audit.read';

export const AuditQuerySchema = BaseListQuerySchema.extend({
    event_type: csv(z.string().max(120)).meta({ description: 'Only these event types, comma-separated.', example: 'membership.role_assigned,api_key.created' }),
    actor_user_id: z.string().uuid().optional().describe('Only events by this user (user ID, not membership ID).'),
    actor_type: z.nativeEnum(AuditActorType).optional().describe('Only events by this kind of actor: `USER`, `SERVICE_ACCOUNT`, `SYSTEM` (background jobs) or `PLATFORM_ADMIN` (Logiqdev staff).'),
    resource_type: z.string().max(80).optional().meta({ description: 'Only events on this resource type.', example: 'membership' }),
    resource_id: z.string().max(80).optional().describe('Only events on this resource ID.'),
    outcome: z.nativeEnum(AuditOutcome).optional().describe('Only events with this outcome: `SUCCESS`, `FAILURE` or `DENIED`.'),
    branch_id: z.string().uuid().optional().describe('Only events recorded for this branch.'),
    channel: csv(z.nativeEnum(AccessChannel)).meta({ description: 'Only events from these channels, comma-separated: `UI`, `API`, `MCP`, `ASSISTANT`, `AUTOMATION`, `SYSTEM`.', example: 'API,MCP' }),
    api_key_id: z.string().uuid().optional().describe('Only events made with this API key.'),
    actor_service_account_id: z.string().uuid().optional().describe('Only events by this service account.'),
    mcp_tool_name: z.string().max(120).optional().describe('Only events caused by this MCP tool (exact name).'),
    mcp_client_name: z.string().max(200).optional().describe('Only events from MCP clients whose name contains this text (case-insensitive).'),
    mcp_tool_call_id: z.string().uuid().optional().describe('Only events caused by this MCP tool call.'),
    from: z.coerce.date().optional().meta({ description: 'Only events at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only events at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Page size, 1 to 200. Defaults to 50.'),
});
export type AuditQuery = z.infer<typeof AuditQuerySchema>;

/** Read side of the immutable audit log (01 §99–100, §139). Writes always go through AuditService. */
@Injectable()
export class AuditLogService {
    constructor(private readonly prisma: PrismaService) { }

    /** Branch-scoped readers only see events of their branches. */
    private scopeWhere(ctx: OrgContext): Prisma.AuditEventWhereInput {
        const scope = ctx.scopeOf(READ);
        if (!scope || scope.organization) return {};
        return { branch_id: { in: scope.branch_ids } };
    }

    async findAll(ctx: OrgContext, query: AuditQuery) {
        const where: Prisma.AuditEventWhereInput = {
            organization_id: ctx.organization_id,
            ...this.scopeWhere(ctx),
            ...(query.event_type?.length && { event_type: { in: query.event_type } }),
            ...(query.actor_user_id && { actor_user_id: query.actor_user_id }),
            ...(query.actor_type && { actor_type: query.actor_type }),
            ...(query.resource_type && { resource_type: query.resource_type }),
            ...(query.resource_id && { resource_id: query.resource_id }),
            ...(query.outcome && { outcome: query.outcome }),
            ...(query.branch_id && { branch_id: query.branch_id }),
            ...(query.channel?.length && { channel: { in: query.channel } }),
            ...(query.api_key_id && { api_key_id: query.api_key_id }),
            ...(query.actor_service_account_id && { actor_service_account_id: query.actor_service_account_id }),
            ...(query.mcp_tool_name && { mcp_tool_name: query.mcp_tool_name }),
            ...(query.mcp_client_name && { mcp_client_name: { contains: query.mcp_client_name, mode: 'insensitive' } }),
            ...(query.mcp_tool_call_id && { mcp_tool_call_id: query.mcp_tool_call_id }),
            ...(query.search && {
                OR: [
                    { event_type: { contains: query.search, mode: 'insensitive' } },
                    { resource_id: { contains: query.search } },
                    { ip_address: { contains: query.search } },
                    { mcp_tool_name: { contains: query.search, mode: 'insensitive' } },
                    { mcp_client_name: { contains: query.search, mode: 'insensitive' } },
                ],
            }),
            ...((query.from || query.to) && { created_at: { ...(query.from && { gte: query.from }), ...(query.to && { lte: query.to }) } }),
        };
        const [items, total] = await Promise.all([
            this.prisma.auditEvent.findMany({
                where,
                ...skipTake(query),
                orderBy: { created_at: query.order_direction === 'asc' ? 'asc' : 'desc' },
                include: { actor_user: { select: USER_SELECT } },
            }),
            this.prisma.auditEvent.count({ where }),
        ]);
        return paginate(await this.withCredentials(ctx, items), total, query);
    }

    /** Rows keep plain ids (they outlive keys, accounts and members): resolve service account, API key and confirmer names. */
    private async withCredentials<T extends { actor_service_account_id: string | null; api_key_id: string | null; confirmed_by_membership_id: string | null }>(ctx: OrgContext, items: T[]) {
        const ids = (pick: (i: T) => string | null) => [...new Set(items.map(pick).filter(Boolean) as string[])];
        const saIds = ids((i) => i.actor_service_account_id);
        const keyIds = ids((i) => i.api_key_id);
        const confirmerIds = ids((i) => i.confirmed_by_membership_id);
        const [accounts, keys, confirmers] = await Promise.all([
            saIds.length ? this.prisma.serviceAccount.findMany({ where: { id: { in: saIds }, organization_id: ctx.organization_id }, select: { id: true, name: true } }) : [],
            keyIds.length ? this.prisma.apiKey.findMany({ where: { id: { in: keyIds }, organization_id: ctx.organization_id }, select: { id: true, name: true, key_prefix: true } }) : [],
            confirmerIds.length ? this.prisma.membership.findMany({ where: { id: { in: confirmerIds }, organization_id: ctx.organization_id }, select: { id: true, user: { select: USER_SELECT } } }) : [],
        ]);
        return items.map((i) => ({
            ...i,
            actor_service_account: accounts.find((a) => a.id === i.actor_service_account_id) ?? null,
            api_key: keys.find((k) => k.id === i.api_key_id) ?? null,
            confirmed_by: confirmers.find((m) => m.id === i.confirmed_by_membership_id)?.user ?? null,
        }));
    }

    async findOne(ctx: OrgContext, id: string) {
        const event = await this.prisma.auditEvent.findFirst({ where: { id, organization_id: ctx.organization_id, ...this.scopeWhere(ctx) }, include: { actor_user: { select: USER_SELECT } } });
        if (!event) throw new NotFoundException({ message: 'Audit event not found', code: 'audit_event_not_found' });
        const related = event.resource_id
            ? await this.prisma.auditEvent.findMany({
                where: { organization_id: ctx.organization_id, resource_id: event.resource_id, id: { not: id }, ...this.scopeWhere(ctx) },
                orderBy: { created_at: 'desc' },
                take: 10,
                select: { id: true, event_type: true, created_at: true, outcome: true, actor_user: { select: USER_SELECT } },
            })
            : [];
        const [withNames] = await this.withCredentials(ctx, [event]);
        return { ...withNames, related };
    }

    types() {
        return Object.entries(AUDIT_EVENT_TYPES).map(([event_type, meta]) => ({ event_type, ...meta }));
    }
}
