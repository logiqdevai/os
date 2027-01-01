import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, randomUUID } from 'crypto';
import type { Response } from 'express';
import type { AuthorizationParams, OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { InvalidGrantError, InvalidTokenError, TemporarilyUnavailableError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { MembershipStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RedisService } from '@/core/databases/redis/redis.service';
import { decryptSecret, encryptSecret } from '@/shared/utils/crypto/secret-box.utils';
import { MCP_OAUTH, mcpUrls, redisKeys } from './mcp-oauth.constants';
import { PendingAuthorization, IssuedCode, McpTokenExtra } from './interfaces/mcp-oauth.interface';
import { sha256 } from '@/shared/utils/crypto/hash.utils';
import { appBaseUrl } from '@/shared/config/app-urls';

const opaque = (prefix: string) => `${prefix}${randomBytes(32).toString('base64url')}`;

type ActiveGrant = Prisma.McpOAuthGrantGetPayload<{ include: { organization: { select: { display_name: true } }; client: { select: { client_id: true; client_name: true } } } }>;

/**
 * OAuth 2.1 authorization server of the MCP endpoint, plugged into the official MCP SDK router
 * (`mcpAuthRouter`: metadata, /authorize, /token, /register, /revoke; PKCE is verified by the SDK).
 *
 * - Clients register themselves (RFC 7591) → McpOAuthClient.
 * - /authorize parks the request and sends the browser to the app's consent screen, where the member signs in, picks
 *   one or more organizations and approves → one McpOAuthGrant (the "MCP connection") per organization + a one-time code.
 * - Tokens are opaque; only SHA-256 hashes are stored (McpOAuthToken). Refresh rotates the pair.
 * - An access token resolves to the member's grants (McpOAuthTokenGrant). Each tool call runs in one of those
 *   organizations (the default one, or the call's `organization_id`) and goes through the central authorization
 *   service like any other request; the token is accepted only by /mcp (REST keeps user tokens and API keys).
 */
@Injectable()
export class McpOAuthProvider implements OAuthServerProvider {
    private readonly logger = new Logger(McpOAuthProvider.name);
    readonly urls: ReturnType<typeof mcpUrls>;
    private readonly appUrl: string;

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        config: ConfigService,
    ) {
        this.urls = mcpUrls(config.get<string>('API_URL') ?? 'http://localhost:3000');
        this.appUrl = appBaseUrl(config);
    }

    // ---------------------------------------------------------------- clients (dynamic registration)

    readonly clientsStore: OAuthRegisteredClientsStore = {
        getClient: async (clientId: string) => {
            const row = await this.prisma.mcpOAuthClient.findUnique({ where: { client_id: clientId } });
            return row ? this.toClientInfo(row) : undefined;
        },
        registerClient: async (client: Omit<OAuthClientInformationFull, 'client_id' | 'client_id_issued_at'> & { client_id?: string; client_id_issued_at?: number }) => {
            const clientId = client.client_id ?? randomUUID();
            const { client_secret, ...metadata } = client;
            const row = await this.prisma.mcpOAuthClient.create({
                data: {
                    client_id: clientId,
                    client_secret_ciphertext: client_secret ? encryptSecret(client_secret) : null,
                    client_secret_expires_at: client.client_secret_expires_at ? new Date(client.client_secret_expires_at * 1000) : null,
                    client_name: client.client_name?.slice(0, 200) ?? null,
                    client_uri: client.client_uri ?? null,
                    logo_uri: client.logo_uri ?? null,
                    software_id: client.software_id ?? null,
                    software_version: client.software_version ?? null,
                    redirect_uris: client.redirect_uris.map(String),
                    token_endpoint_auth_method: client.token_endpoint_auth_method ?? 'client_secret_basic',
                    metadata: { ...metadata, client_id: clientId, client_id_issued_at: client.client_id_issued_at ?? Math.floor(Date.now() / 1000) } as Prisma.InputJsonValue,
                },
            });
            return this.toClientInfo(row);
        },
    };

    private toClientInfo(row: { client_id: string; client_secret_ciphertext: string | null; metadata: Prisma.JsonValue }): OAuthClientInformationFull {
        const meta = row.metadata as unknown as OAuthClientInformationFull;
        return { ...meta, client_id: row.client_id, ...(row.client_secret_ciphertext && { client_secret: decryptSecret(row.client_secret_ciphertext) }) };
    }

    // ---------------------------------------------------------------- authorize → consent screen

    async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
        if (!this.redis.available) throw new TemporarilyUnavailableError('Authorization is temporarily unavailable. Try again in a moment.');
        const id = randomUUID();
        const pending: PendingAuthorization = {
            client_id: client.client_id,
            redirect_uri: params.redirectUri,
            code_challenge: params.codeChallenge,
            state: params.state,
            scopes: params.scopes?.length ? params.scopes : [MCP_OAUTH.SCOPE],
            resource: params.resource?.href,
            created_at: new Date().toISOString(),
        };
        await this.redis.set(redisKeys.request(id), pending, MCP_OAUTH.AUTHORIZATION_REQUEST_TTL_SECONDS);
        res.redirect(302, `${this.appUrl}${MCP_OAUTH.CONSENT_PATH}?request=${id}`);
    }

    async pendingRequest(id: string) {
        return this.redis.get<PendingAuthorization>(redisKeys.request(id));
    }

    async dropRequest(id: string) {
        await this.redis.del(redisKeys.request(id));
    }

    /**
     * After consent: one-time code bound to the grants (one per organization picked), client, redirect URI and PKCE
     * challenge. Returns the redirect URL.
     */
    async issueCode(pending: PendingAuthorization, grantIds: string[], defaultOrganizationId: string) {
        const code = randomBytes(32).toString('base64url');
        const issued: IssuedCode = { grant_ids: grantIds, default_organization_id: defaultOrganizationId, client_id: pending.client_id, redirect_uri: pending.redirect_uri, code_challenge: pending.code_challenge, resource: pending.resource };
        await this.redis.set(redisKeys.code(sha256(code)), issued, MCP_OAUTH.AUTHORIZATION_CODE_TTL_SECONDS);
        return this.redirectWith(pending, { code });
    }

    /** Redirect URL back to the client with the given parameters (and the original state). */
    redirectWith(pending: PendingAuthorization, params: Record<string, string>) {
        const url = new URL(pending.redirect_uri);
        for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
        if (pending.state) url.searchParams.set('state', pending.state);
        return url.href;
    }

    async challengeForAuthorizationCode(client: OAuthClientInformationFull, authorizationCode: string): Promise<string> {
        const issued = await this.redis.get<IssuedCode>(redisKeys.code(sha256(authorizationCode)));
        if (!issued || issued.client_id !== client.client_id) throw new InvalidGrantError('Invalid or expired authorization code');
        return issued.code_challenge;
    }

    async exchangeAuthorizationCode(client: OAuthClientInformationFull, authorizationCode: string, _codeVerifier?: string, redirectUri?: string): Promise<OAuthTokens> {
        const key = redisKeys.code(sha256(authorizationCode));
        const issued = await this.redis.get<IssuedCode>(key);
        if (!issued || issued.client_id !== client.client_id) throw new InvalidGrantError('Invalid or expired authorization code');
        await this.redis.del(key); // single use
        if (redirectUri && redirectUri !== issued.redirect_uri) throw new InvalidGrantError('redirect_uri does not match the authorization request');
        const grants = await this.activeGrants(issued.grant_ids);
        if (!grants.length) throw new InvalidGrantError('This connection was revoked');
        return this.issueTokens(grants, issued.default_organization_id, grants[0].scopes);
    }

    async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string, scopes?: string[]): Promise<OAuthTokens> {
        const row = await this.prisma.mcpOAuthToken.findUnique({
            where: { refresh_token_hash: sha256(refreshToken) },
            include: { client: { select: { client_id: true } }, grants: { select: { grant_id: true } } },
        });
        if (!row || row.revoked_at || !row.refresh_expires_at || row.refresh_expires_at < new Date() || row.client.client_id !== client.client_id) {
            throw new InvalidGrantError('Invalid or expired refresh token');
        }
        // Organizations whose grant was revoked since stay out of the new pair.
        const grants = await this.activeGrants(row.grants.map((g) => g.grant_id));
        if (!grants.length) throw new InvalidGrantError('This connection was revoked');
        // Rotation: the old pair stops working the moment a new one is issued.
        await this.prisma.mcpOAuthToken.update({ where: { id: row.id }, data: { revoked_at: new Date() } });
        const all = grants[0].scopes;
        const granted = scopes?.length ? scopes.filter((s) => all.includes(s)) : all;
        return this.issueTokens(grants, row.default_organization_id, granted.length ? granted : all);
    }

    private async issueTokens(grants: ActiveGrant[], defaultOrganizationId: string, scopes: string[]): Promise<OAuthTokens> {
        const access = opaque(MCP_OAUTH.ACCESS_TOKEN_PREFIX);
        const refresh = opaque(MCP_OAUTH.REFRESH_TOKEN_PREFIX);
        const now = Date.now();
        await this.prisma.mcpOAuthToken.create({
            data: {
                client_id: grants[0].client_id,
                default_organization_id: defaultOrganizationId,
                access_token_hash: sha256(access),
                refresh_token_hash: sha256(refresh),
                access_expires_at: new Date(now + MCP_OAUTH.ACCESS_TOKEN_TTL_SECONDS * 1000),
                refresh_expires_at: new Date(now + MCP_OAUTH.REFRESH_TOKEN_TTL_SECONDS * 1000),
                grants: { create: grants.map((g) => ({ grant_id: g.id })) },
            },
        });
        return { access_token: access, token_type: 'bearer', expires_in: MCP_OAUTH.ACCESS_TOKEN_TTL_SECONDS, refresh_token: refresh, scope: scopes.join(' ') };
    }

    /** Grants that are not revoked and whose member is still active in a live organization. */
    private async activeGrants(grantIds: string[]): Promise<ActiveGrant[]> {
        if (!grantIds.length) return [];
        const grants = await this.prisma.mcpOAuthGrant.findMany({
            where: { id: { in: grantIds }, revoked_at: null, organization: { deleted_at: null } },
            include: { organization: { select: { display_name: true } }, client: { select: { client_id: true, client_name: true } } },
        });
        if (!grants.length) return [];
        const members = await this.prisma.membership.findMany({ where: { id: { in: grants.map((g) => g.membership_id) }, status: MembershipStatus.ACTIVE }, select: { id: true, organization_id: true, user_id: true } });
        return grants.filter((g) => members.some((m) => m.id === g.membership_id && m.organization_id === g.organization_id && m.user_id === g.user_id));
    }

    // ---------------------------------------------------------------- resource server side

    async verifyAccessToken(token: string): Promise<AuthInfo> {
        if (!token.startsWith(MCP_OAUTH.ACCESS_TOKEN_PREFIX)) throw new InvalidTokenError('Not an MCP access token');
        const row = await this.prisma.mcpOAuthToken.findUnique({
            where: { access_token_hash: sha256(token) },
            select: { revoked_at: true, access_expires_at: true, default_organization_id: true, grants: { select: { grant_id: true } } },
        });
        if (!row || row.revoked_at) throw new InvalidTokenError('Invalid or revoked token');
        if (row.access_expires_at < new Date()) throw new InvalidTokenError('Token expired');
        const grants = await this.activeGrants(row.grants.map((g) => g.grant_id));
        if (!grants.length) throw new InvalidTokenError('This connection was revoked');
        // Default organization first (or the first one still granted), then the others by name.
        const organizations = grants
            .map((g) => ({ grant_id: g.id, organization_id: g.organization_id, organization_name: g.organization.display_name, membership_id: g.membership_id }))
            .sort((a, b) => Number(b.organization_id === row.default_organization_id) - Number(a.organization_id === row.default_organization_id) || a.organization_name.localeCompare(b.organization_name));
        const first = grants.find((g) => g.id === organizations[0].grant_id)!;
        this.touch(first.id);
        const extra: McpTokenExtra = { user_id: first.user_id, client_name: first.client.client_name, organizations };
        return {
            token,
            clientId: first.client.client_id,
            scopes: first.scopes,
            expiresAt: Math.floor(row.access_expires_at.getTime() / 1000),
            resource: this.urls.resource,
            extra: extra as unknown as Record<string, unknown>,
        };
    }

    private readonly lastTouched = new Map<string, number>();

    /**
     * last_used_at of a connection (shown on Admin → MCP) and its client, at most once a minute per connection. Called for
     * the default organization on every request and for another organization when a tool call runs there.
     */
    touch(grantId: string) {
        const last = this.lastTouched.get(grantId);
        if (last && Date.now() - last < 60_000) return;
        this.lastTouched.set(grantId, Date.now());
        const now = new Date();
        this.prisma.mcpOAuthGrant
            .update({ where: { id: grantId }, data: { last_used_at: now, client: { update: { last_used_at: now } } } })
            .catch((error) => this.logger.warn(`Could not record MCP connection use: ${(error as Error).message}`));
    }

    async revokeToken(client: OAuthClientInformationFull, request: OAuthTokenRevocationRequest): Promise<void> {
        const hash = sha256(request.token);
        // Revoking either token of a pair ends the pair (RFC 7009 allows this); unknown tokens are ignored.
        await this.prisma.mcpOAuthToken.updateMany({
            where: { revoked_at: null, OR: [{ access_token_hash: hash }, { refresh_token_hash: hash }], client: { client_id: client.client_id } },
            data: { revoked_at: new Date() },
        });
    }
}
