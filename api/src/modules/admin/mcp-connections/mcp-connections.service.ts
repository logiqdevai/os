import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { isReadOnlyTool, McpRegistry } from '@/core/mcp/mcp.registry';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import { McpOAuthProvider } from '@/core/mcp/oauth/mcp-oauth.provider';
import { MCP_OAUTH } from '@/core/mcp/oauth/mcp-oauth.constants';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { USER_SELECT } from '../shared/admin-access.service';
import { McpConnectionQuery } from './dto/mcp-connection-query.schema';

const READ = 'organizations.mcp_connections.read';
const MANAGE = 'organizations.mcp_connections.manage';

/**
 * MCP connections (01 §75): OAuth grants of MCP clients in this organization. Every member sees and revokes their own;
 * organizations.mcp_connections.read lists everyone's, organizations.mcp_connections.manage revokes anyone's.
 */
@Injectable()
export class McpConnectionsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: McpRegistry,
        private readonly provider: McpOAuthProvider,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly toolPermissions: McpToolPermissionsService,
    ) { }

    /**
     * How to connect: endpoint + discovery URLs, and the tools the caller's MCP clients would see — tools set to Never
     * (organization policy or the member's own choice) are left out; `mode` is the effective mode for their agents.
     */
    async server(ctx: OrgContext) {
        const u = this.provider.urls;
        const modes = await this.toolPermissions.modes(ctx, true);
        return {
            mcp_url: u.resource.href,
            protected_resource_metadata_url: u.resourceMetadata.href,
            authorization_server_metadata_url: u.authorizationServerMetadata.href,
            issuer: u.issuer.href,
            scopes: [MCP_OAUTH.SCOPE],
            access_token_ttl_seconds: MCP_OAUTH.ACCESS_TOKEN_TTL_SECONDS,
            refresh_token_ttl_days: MCP_OAUTH.REFRESH_TOKEN_TTL_SECONDS / 86400,
            tools: this.registry.listFor(ctx)
                .map((t) => ({ name: t.name, description: t.description, permission: t.permission, module: t.module, sensitive: !!t.sensitive, read_only: isReadOnlyTool(t), mode: this.toolPermissions.effective(t, modes).mode }))
                .filter((t) => t.mode !== 'BLOCK'),
        };
    }

    async findAll(ctx: OrgContext, query: McpConnectionQuery) {
        const mineOnly = query.mine || !ctx.can(READ);
        const where: Prisma.McpOAuthGrantWhereInput = {
            organization_id: ctx.organization_id,
            revoked_at: query.status === 'revoked' ? { not: null } : null,
            ...(mineOnly ? { membership_id: ctx.membership_id ?? '__none__' } : query.membership_id ? { membership_id: query.membership_id } : {}),
            ...(query.search && { client: { client_name: { contains: query.search, mode: 'insensitive' } } }),
        };
        const now = new Date();
        const [rows, total] = await Promise.all([
            this.prisma.mcpOAuthGrant.findMany({
                where,
                ...skipTake(query),
                orderBy: orderBy(query, ['created_at', 'last_used_at'], 'created_at'),
                include: {
                    client: { select: { id: true, client_id: true, client_name: true, client_uri: true, logo_uri: true, software_id: true, software_version: true, redirect_uris: true, created_at: true } },
                    _count: { select: { tokens: { where: { token: { revoked_at: null, refresh_expires_at: { gt: now } } } } } },
                },
            }),
            this.prisma.mcpOAuthGrant.count({ where }),
        ]);
        const memberIds = [...new Set(rows.flatMap((r) => [r.membership_id, r.revoked_by_membership_id]).filter(Boolean) as string[])];
        const members = memberIds.length ? await this.prisma.membership.findMany({ where: { id: { in: memberIds }, organization_id: ctx.organization_id }, select: { id: true, user: { select: USER_SELECT } } }) : [];
        const member = (id: string | null) => (id ? members.find((m) => m.id === id) ?? null : null);
        const callCounts = rows.length
            ? await this.prisma.apiCall.groupBy({ by: ['oauth_grant_id'], where: { organization_id: ctx.organization_id, oauth_grant_id: { in: rows.map((r) => r.id) }, created_at: { gte: new Date(Date.now() - 30 * 86400000) } }, _count: { _all: true } })
            : [];
        const data = rows.map(({ _count, ...r }) => ({
            ...r,
            member: member(r.membership_id),
            revoked_by: member(r.revoked_by_membership_id),
            /** Refreshable token pairs still alive (≈ client sessions). */
            active_sessions: _count.tokens,
            calls_30d: callCounts.find((c) => c.oauth_grant_id === r.id)?._count._all ?? 0,
            is_mine: r.membership_id === ctx.membership_id,
            can_revoke: !r.revoked_at && (r.membership_id === ctx.membership_id || ctx.can(MANAGE)),
        }));
        return { ...paginate(data, total, query), can: { read_all: ctx.can(READ), manage: ctx.can(MANAGE) } };
    }

    async revoke(ctx: OrgContext, id: string) {
        const grant = await this.prisma.mcpOAuthGrant.findFirst({ where: { id, organization_id: ctx.organization_id }, include: { client: { select: { client_name: true } } } });
        // Someone else's connection is invisible without the read permission.
        if (!grant || (grant.membership_id !== ctx.membership_id && !ctx.can(READ))) throw new NotFoundException({ message: 'Connection not found', code: 'mcp_connection_not_found' });
        if (grant.membership_id !== ctx.membership_id && !ctx.can(MANAGE)) {
            throw new ForbiddenException({ message: `Revoking someone else's connection needs ${MANAGE}`, code: 'permission_denied', permissions: [MANAGE] });
        }
        if (grant.revoked_at) return grant;
        const now = new Date();
        const [updated] = await this.prisma.$transaction([
            this.prisma.mcpOAuthGrant.update({ where: { id }, data: { revoked_at: now, revoked_by_membership_id: ctx.membership_id } }),
            // Tokens that covered only this organization end; tokens that also cover other organizations keep working there
            // (the revoked grant is left out of them on every request).
            this.prisma.mcpOAuthToken.updateMany({
                where: { revoked_at: null, grants: { some: { grant_id: id }, every: { OR: [{ grant_id: id }, { grant: { revoked_at: { not: null } } }] } } },
                data: { revoked_at: now },
            }),
        ]);
        await this.audit.record(ctx, 'mcp_connection.revoked', { resource_type: 'mcp_oauth_grant', resource_id: id, metadata: { client_name: grant.client.client_name, membership_id: grant.membership_id } });
        this.events.publish(ctx, { event_key: 'organizations.mcp_connection.revoked', module: ModuleKey.ADMINISTRATION, entity_kind: 'mcp_oauth_grant', entity_id: id, payload: { client_name: grant.client.client_name, membership_id: grant.membership_id } });
        return updated;
    }
}
