import { BadRequestException, ForbiddenException, GoneException, Injectable, UnauthorizedException } from '@nestjs/common';
import { MembershipStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { AuditService } from '@/shared/audit/audit.service';
import { McpOAuthProvider } from './mcp-oauth.provider';
import { PendingAuthorization } from './interfaces/mcp-oauth.interface';
import { ApproveInput } from './dto/mcp-oauth-consent.dto';

/**
 * Consent screen backend (app route /oauth/authorize?request=…). The signed-in member sees which MCP client asks for
 * access, picks one or more of their organizations (and the default one) and approves or denies. Approving creates (or
 * renews) the member's McpOAuthGrant for that client in each organization and returns the redirect back to the client
 * with a one-time code that covers all of them.
 */
@Injectable()
export class McpOAuthConsentService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly provider: McpOAuthProvider,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
    ) { }

    private async pending(requestId: string): Promise<PendingAuthorization> {
        const pending = await this.provider.pendingRequest(requestId);
        if (!pending) throw new GoneException({ message: 'This sign-in request expired. Start the connection again from your MCP client.', code: 'mcp_authorization_expired' });
        return pending;
    }

    async describe(userId: string, requestId: string, revokedOrganizationIds: string[] = []) {
        const pending = await this.pending(requestId);
        const client = await this.prisma.mcpOAuthClient.findUnique({ where: { client_id: pending.client_id }, select: { id: true, client_name: true, client_uri: true, logo_uri: true, software_id: true, software_version: true, created_at: true } });
        if (!client) throw new GoneException({ message: 'This MCP client is no longer registered.', code: 'mcp_client_unknown' });
        const memberships = await this.prisma.membership.findMany({
            where: { user_id: userId, status: MembershipStatus.ACTIVE, organization: { deleted_at: null }, organization_id: { notIn: revokedOrganizationIds } },
            select: { id: true, organization: { select: { id: true, display_name: true } } },
            orderBy: { joined_at: 'asc' },
        });
        const existing = await this.prisma.mcpOAuthGrant.findMany({ where: { client_id: client.id, user_id: userId, revoked_at: null }, select: { organization_id: true } });
        return {
            client: { name: client.client_name ?? 'Unnamed MCP client', uri: client.client_uri, logo_uri: client.logo_uri, software: [client.software_id, client.software_version].filter(Boolean).join(' ') || null, registered_at: client.created_at },
            redirect_host: new URL(pending.redirect_uri).host,
            scopes: pending.scopes,
            organizations: memberships.map(({ organization: o }) => ({ id: o.id, name: o.display_name, already_connected: existing.some((g) => g.organization_id === o.id) })),
        };
    }

    async approve(
        userId: string,
        requestId: string,
        selection: ApproveInput,
        revokedOrganizationIds: string[],
        meta: { ip_address?: string | null; user_agent?: string | null },
    ) {
        const pending = await this.pending(requestId);
        const client = await this.prisma.mcpOAuthClient.findUnique({ where: { client_id: pending.client_id }, select: { id: true, client_name: true } });
        if (!client) throw new BadRequestException({ message: 'This MCP client is no longer registered.', code: 'mcp_client_unknown' });

        // Check every organization before writing anything: one refusal connects none of them.
        const checked = [];
        for (const organizationId of selection.organization_ids ?? []) {
            const membership = await this.authorization.resolveMembership(userId, organizationId);
            // Same rule as every organization request: a session signed out of this organization cannot act in it.
            if (revokedOrganizationIds.includes(membership.organization_id)) {
                throw new UnauthorizedException({ message: 'An administrator of one of these organizations signed you out. Sign in again.', code: 'session_revoked' });
            }
            const ctx = await this.authorization.contextFor({ organization_id: membership.organization_id, membership_id: membership.id, channel: 'ui' });
            if (!ctx.effective.modules.length) throw new ForbiddenException({ message: 'You have no access to any module in one of these organizations.', code: 'no_module_access' });
            Object.assign(ctx, meta);
            checked.push({ membership, ctx });
        }

        const grantIds: string[] = [];
        for (const { membership, ctx } of checked) {
            // One connection per member + client + organization: reconnecting renews it instead of piling up grants.
            const existing = await this.prisma.mcpOAuthGrant.findFirst({ where: { client_id: client.id, membership_id: membership.id, organization_id: membership.organization_id, revoked_at: null } });
            const grant = existing
                ? await this.prisma.mcpOAuthGrant.update({ where: { id: existing.id }, data: { scopes: pending.scopes } })
                : await this.prisma.mcpOAuthGrant.create({ data: { organization_id: membership.organization_id, membership_id: membership.id, user_id: userId, client_id: client.id, scopes: pending.scopes } });
            grantIds.push(grant.id);
            await this.audit.record(ctx, 'mcp_connection.created', {
                resource_type: 'mcp_oauth_grant',
                resource_id: grant.id,
                metadata: { client_name: client.client_name, scopes: pending.scopes, renewed: !!existing, organization_count: checked.length },
            });
        }
        const redirect_url = await this.provider.issueCode(pending, grantIds, selection.default_organization_id ?? checked[0].membership.organization_id);
        await this.provider.dropRequest(requestId);
        return { redirect_url };
    }

    async deny(requestId: string) {
        const pending = await this.pending(requestId);
        await this.provider.dropRequest(requestId);
        return { redirect_url: this.provider.redirectWith(pending, { error: 'access_denied', error_description: 'The user denied access' }) };
    }
}
