import { OnModuleDestroy } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { RealtimeTopics } from '@/core/realtime/realtime.types';
import { DATA_CHANGED_EVENT } from '@/core/realtime/interfaces/data-changes.interface';
import { PortalGuard } from '../common/portal.guard';
import { PortalContext } from '../common/portal-context';

const orgRoom = (organizationId: string) => `portal-org:${organizationId}`;

/**
 * Live customer portal (07, namespace `/portal`): every portal page refreshes as soon as its data changes, whoever
 * changed it (the agency in the web app, the REST API, MCP and AI agents, automation, email, another person of the company).
 * Handshake: `auth.token` (the portal user's JWT) + `auth.portal_membership_id`, resolved with the same checks as the
 * portal REST guard (active membership, MFA, portal and company switched on); `ready` {} once accepted.
 * Server → client: `data.changed` {} — something in the agency's organization changed: refetch what is on screen
 * through REST, which applies the portal's visibility rules. It carries nothing, not even table names, so a customer never
 * learns what the agency works on. Source: the organization's `data.changed` realtime event (core/realtime/data-changes.service.ts),
 * which reaches every API instance through Redis.
 */
@WebSocketGateway({ namespace: '/portal', cors: { origin: true, credentials: false } })
export class PortalLiveGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
    @WebSocketServer() server: Namespace;
    /** One realtime subscription per organization with portal users connected to this instance. */
    private readonly orgs = new Map<string, { sockets: number; stop: () => void }>();

    constructor(
        private readonly credentials: CredentialsService,
        private readonly guard: PortalGuard,
        private readonly realtime: RealtimeService,
    ) { }

    afterInit(server: Namespace) {
        this.server = server;
    }

    onModuleDestroy() {
        for (const { stop } of this.orgs.values()) stop();
        this.orgs.clear();
    }

    async handleConnection(client: Socket) {
        try {
            const auth = (client.handshake.auth ?? {}) as { token?: string; portal_membership_id?: string };
            if (!auth.token) throw new Error('Authentication required');
            const principal = await this.credentials.resolve(auth.token, client.handshake.address, { activity: false });
            const portal = await this.guard.resolve(principal, auth.portal_membership_id || null, client.handshake.address, (client.handshake.headers['user-agent'] as string) ?? null);
            if (client.disconnected) return;
            client.data = { portal } satisfies { portal: PortalContext };
            await client.join(orgRoom(portal.organization_id));
            this.follow(portal.organization_id);
            client.emit('ready', {});
        } catch (error) {
            const message = (error as { response?: { message?: string } })?.response?.message ?? (error as Error).message ?? 'Unauthorized';
            client.emit('error', { message, code: 'unauthorized' });
            client.disconnect(true);
        }
    }

    handleDisconnect(client: Socket) {
        const portal = (client.data as { portal?: PortalContext } | undefined)?.portal;
        if (portal) this.unfollow(portal.organization_id);
    }

    private follow(organizationId: string) {
        const current = this.orgs.get(organizationId);
        if (current) {
            current.sockets++;
            return;
        }
        const stop = this.realtime.listen(RealtimeTopics.organization(organizationId), (e) => {
            if (e.event === DATA_CHANGED_EVENT) this.server?.to(orgRoom(organizationId)).emit(DATA_CHANGED_EVENT, {});
        });
        this.orgs.set(organizationId, { sockets: 1, stop });
    }

    private unfollow(organizationId: string) {
        const current = this.orgs.get(organizationId);
        if (!current || --current.sockets > 0) return;
        current.stop();
        this.orgs.delete(organizationId);
    }
}
