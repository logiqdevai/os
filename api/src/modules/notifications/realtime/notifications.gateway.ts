import { Injectable, Logger } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { parseCorsUrls, resolveCorsOrigins } from '@/shared/config/cors';

/** Same origins as the HTTP CORS config in main.ts (evaluated per handshake, so env is always loaded). */
function allowedOrigins() {
    return resolveCorsOrigins({ nodeEnv: process.env.NODE_ENV, corsUrls: parseCorsUrls(process.env.CORS_URLS), appUrl: process.env.APP_URL, landingUrl: process.env.LANDING_URL });
}

const memberRoom = (membershipId: string) => `m:${membershipId}`;

/**
 * 14 — inbox change signal. A signed-in member's sockets join their own room only; the server emits
 * `notifications.changed` (no payload beyond the reason) when notifications are created for them or when they change
 * read / archive state from another tab or device. The app then refetches its counts and open inbox, so the inbox
 * stays live without polling. Nothing private travels over the socket: clients re-read through the REST API, which
 * applies the usual permission checks.
 *
 * Handshake: `auth.token` (or `Authorization: Bearer`) + optional `auth.organization_id` / `X-Organization-Id`.
 */
@Injectable()
@WebSocketGateway({
    namespace: '/notifications',
    cors: { origin: (origin: string | undefined, cb: (err: Error | null, ok?: boolean) => void) => cb(null, !origin || allowedOrigins().includes(origin)), credentials: true },
})
export class NotificationsGateway implements OnGatewayInit, OnGatewayConnection {
    private readonly logger = new Logger(NotificationsGateway.name);
    @WebSocketServer() private server?: Namespace;

    constructor(
        private readonly credentials: CredentialsService,
        private readonly authorization: AuthorizationService,
    ) { }

    afterInit() {
        this.logger.log('Notifications realtime ready on /notifications');
    }

    async handleConnection(client: Socket) {
        try {
            const auth = (client.handshake.auth ?? {}) as { token?: string; organization_id?: string };
            const header = client.handshake.headers['authorization'];
            const token = auth.token || (typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : undefined);
            if (!token) throw new Error('Authentication required');
            const orgHeader = client.handshake.headers['x-organization-id'];
            const orgId = auth.organization_id || (typeof orgHeader === 'string' ? orgHeader : null);
            const principal = await this.credentials.resolve(token, client.handshake.address);
            if (principal.kind === 'api_key') throw new Error('Inbox updates are for signed-in members');
            const ctx = await this.authorization.buildContext(principal, orgId || null, 'ui', {
                ip_address: client.handshake.address,
                user_agent: (client.handshake.headers['user-agent'] as string) ?? null,
            });
            if (!ctx.membership_id) throw new Error('Only organization members have an inbox');
            await client.join(memberRoom(ctx.membership_id));
            client.emit('ready', { membership_id: ctx.membership_id });
        } catch (error) {
            const message = (error as { response?: { message?: string } })?.response?.message ?? (error as Error).message ?? 'Unauthorized';
            client.emit('error', { message, code: 'unauthorized' });
            client.disconnect(true);
        }
    }

    /** Tell these members' open apps that their inbox changed. Fire-and-forget; never throws. */
    changed(membershipIds: (string | null | undefined)[], reason: 'created' | 'updated') {
        if (!this.server) return;
        const rooms = [...new Set(membershipIds.filter((m): m is string => !!m))].map(memberRoom);
        if (rooms.length) this.server.to(rooms).emit('notifications.changed', { reason });
    }
}
