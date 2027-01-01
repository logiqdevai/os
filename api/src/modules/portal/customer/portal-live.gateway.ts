import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { EventsService } from '@/shared/events/events.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';
import { PortalGuard } from '../common/portal.guard';
import { PortalContext } from '../common/portal-context';
import { PortalCustomerService } from './portal-customer.service';

const ticketRoom = (ticketId: string) => `portal:ticket:${ticketId}`;
const conversationRoom = (conversationId: string) => `portal:conv:${conversationId}`;
const WATCH_PREFIX = 'portal:';

/**
 * Live updates of the customer portal (07, namespace `/portal`): a request (ticket) or conversation thread refreshes as
 * soon as the team replies or changes its status, without polling.
 * Handshake: `auth.token` (the portal user's JWT) + `auth.portal_membership_id`, resolved with the same checks as the
 * portal REST guard (active membership, MFA, portal and company switched on).
 * Client → server: `thread.watch` {request_id? | conversation_id?} (checked like GET /portal/requests/:id and
 *   GET /portal/conversations/:id; one thread at a time) · `thread.unwatch` {}.
 * Server → client: `thread.updated` {} — refetch the thread through REST. Internal notes never trigger it.
 * It listens to the platform event bus, so replies from every channel (inbox, API, MCP, AI agent, email) are pushed.
 */
@WebSocketGateway({ namespace: '/portal', cors: { origin: true, credentials: false } })
export class PortalLiveGateway implements OnGatewayInit, OnGatewayConnection, OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PortalLiveGateway.name);
    @WebSocketServer() server: Namespace;
    private readonly listener = (e: PublishedEvent) => this.onEvent(e);

    constructor(
        private readonly credentials: CredentialsService,
        private readonly guard: PortalGuard,
        private readonly portal: PortalCustomerService,
        private readonly events: EventsService,
    ) { }

    afterInit(server: Namespace) {
        this.server = server;
    }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    async handleConnection(client: Socket) {
        try {
            const auth = (client.handshake.auth ?? {}) as { token?: string; portal_membership_id?: string };
            if (!auth.token) throw new Error('Authentication required');
            const principal = await this.credentials.resolve(auth.token, client.handshake.address, { activity: false });
            const portal = await this.guard.resolve(principal, auth.portal_membership_id || null, client.handshake.address, (client.handshake.headers['user-agent'] as string) ?? null);
            client.data = { portal } satisfies { portal: PortalContext };
            client.emit('ready', {});
        } catch (error) {
            const message = (error as { response?: { message?: string } })?.response?.message ?? (error as Error).message ?? 'Unauthorized';
            client.emit('error', { message, code: 'unauthorized' });
            client.disconnect(true);
        }
    }

    @SubscribeMessage('thread.watch')
    async watch(@ConnectedSocket() client: Socket, @MessageBody() body: { request_id?: string; conversation_id?: string }) {
        const portal = (client.data as { portal?: PortalContext } | undefined)?.portal;
        if (!portal) return { ok: false };
        try {
            const target = await this.portal.liveThread(portal, { request_id: body?.request_id, conversation_id: body?.conversation_id });
            await this.leaveAll(client);
            for (const id of target.ticket_ids) await client.join(ticketRoom(id));
            for (const id of target.conversation_ids) await client.join(conversationRoom(id));
            return { ok: true };
        } catch {
            return { ok: false };
        }
    }

    @SubscribeMessage('thread.unwatch')
    async unwatch(@ConnectedSocket() client: Socket) {
        await this.leaveAll(client);
        return { ok: true };
    }

    private async leaveAll(client: Socket) {
        for (const room of [...client.rooms]) if (room.startsWith(WATCH_PREFIX)) await client.leave(room);
    }

    private onEvent(e: PublishedEvent) {
        if (!this.server || !e.event_key.startsWith('support.')) return;
        try {
            const payload = (e.payload ?? {}) as Record<string, unknown>;
            if (payload.kind === 'INTERNAL_NOTE') return;
            const rooms: string[] = [];
            if (e.entity_type === 'TICKET' && e.entity_id) rooms.push(ticketRoom(e.entity_id));
            const conversationId = e.entity_type === 'SUPPORT_CONVERSATION' ? e.entity_id : typeof payload.conversation_id === 'string' ? payload.conversation_id : null;
            if (conversationId) rooms.push(conversationRoom(conversationId));
            if (typeof payload.into_conversation_id === 'string') rooms.push(conversationRoom(payload.into_conversation_id));
            if (rooms.length) this.server.to(rooms).emit('thread.updated', {});
        } catch (error) {
            this.logger.warn(`portal live push failed: ${(error as Error).message}`);
        }
    }
}
