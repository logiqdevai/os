import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CALL_ICE_SERVERS, ChannelCallsService, MAX_MEDIA_PEERS } from './calls.service';
import { personName } from './messaging-access.service';
import { MessagingRealtimeService, callRoom, callTopic } from './messaging-realtime.service';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';

const connection = z.string().uuid();
/** Upper bound for one relayed SDP / ICE payload (a normal SDP is 2–8 kB). */
const MAX_SIGNAL_BYTES = 64_000;

export const MediaJoinSchema = z.object({
    connection_id: connection.describe('ID of your realtime connection (one browser tab), from the `realtime.ready` event.'),
    muted: z.boolean().optional().describe('Join with the microphone muted. Default `false`.'),
    camera: z.boolean().optional().describe('Join with the camera on. Default `false`.'),
});
export type MediaJoinInput = z.infer<typeof MediaJoinSchema>;
export const MediaStateSchema = z.object({
    connection_id: connection.describe('ID of your realtime connection that joined the call media.'),
    muted: z.boolean().describe('Whether your microphone is muted.'),
    camera: z.boolean().describe('Whether your camera is on.'),
});
export type MediaStateInput = z.infer<typeof MediaStateSchema>;
export const MediaLeaveSchema = z.object({ connection_id: connection.describe('ID of your realtime connection whose call media should stop.') });
export type MediaLeaveInput = z.infer<typeof MediaLeaveSchema>;
export const MediaSignalSchema = z.object({
    connection_id: connection.describe('ID of your realtime connection (the sending peer).'),
    /** Peer id (= realtime connection id) of the receiver. */
    to: connection.describe('Peer ID of the receiver, as returned in `peers` or received in `call.peer.joined`.'),
    description: z.object({ type: z.enum(['offer', 'answer', 'pranswer', 'rollback']), sdp: z.string().max(MAX_SIGNAL_BYTES).optional() }).nullish().describe('WebRTC session description to relay: `type` and `sdp` (up to 64 KB).'),
    candidate: z.object({ candidate: z.string().max(4000), sdpMid: z.string().max(64).nullish(), sdpMLineIndex: z.number().int().nullish(), usernameFragment: z.string().max(256).nullish() }).nullish().describe('ICE candidate to relay, in the shape of the browser `RTCIceCandidateInit`.'),
});
export type MediaSignalInput = z.infer<typeof MediaSignalSchema>;

interface PeerMeta { name: string; muted: boolean; camera: boolean }

/**
 * Live audio / camera of huddles (12 §44): WebRTC mesh, max MAX_MEDIA_PEERS peers, signaled through the realtime layer.
 * A peer is one realtime connection (one tab): REST calls carry its `connection_id`, which must belong to the caller.
 * Peers live in the realtime room `messaging.call:<id>` (shared across API instances); signaling goes connection to
 * connection, so it works whichever instance holds each stream. The server never sees media.
 */
@Injectable()
export class CallMediaService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: RealtimeService,
        private readonly messaging: MessagingRealtimeService,
        private readonly calls: ChannelCallsService,
    ) { }

    onModuleInit() {
        // A tab with live media closed: tell the peers; leaving the last tab of a member in the call = leaving the call.
        this.realtime.onRoomLeave(async ({ room, entry, connection: conn }) => {
            if (!room.startsWith('messaging.call:')) return;
            const callId = room.slice('messaging.call:'.length);
            this.messaging.toCall(callId, 'call.peer.left', { call_id: callId, peer_id: entry.connection_id, membership_id: entry.membership_id }, { replay: false });
            const others = (await this.realtime.roomMembers(room)).some((e) => e.membership_id === entry.membership_id);
            if (!others) await this.calls.leave(conn.ctx, callId).catch(() => undefined);
        });
    }

    private async assertConnection(ctx: OrgContext, connectionId: string) {
        if (!(await this.realtime.ownsConnection(ctx, connectionId))) {
            throw new BadRequestException({ message: 'Live connection not found. Reload the page and try again.', code: 'realtime_connection_invalid' });
        }
    }

    /** Join the media of a call: same checks and participant row as REST join, then the peer list for the offers. */
    async join(ctx: OrgContext, callId: string, dto: MediaJoinInput) {
        await this.assertConnection(ctx, dto.connection_id);
        await this.calls.join(ctx, callId);
        const room = callRoom(callId);
        const peers = (await this.realtime.roomMembers(room)).filter((e) => e.connection_id !== dto.connection_id);
        if (peers.length >= MAX_MEDIA_PEERS) {
            return { ok: false as const, code: 'call_full', message: `Audio is limited to ${MAX_MEDIA_PEERS} people in a huddle. You are listed in the call; use a meeting link for bigger groups.` };
        }
        // One call per tab: leave media of any other call first.
        for (const other of await this.realtime.roomsOf(dto.connection_id)) {
            if (other.startsWith('messaging.call:') && other !== room) await this.leave(ctx, other.slice('messaging.call:'.length), { connection_id: dto.connection_id });
        }
        const user = await this.prisma.membership.findUnique({ where: { id: ctx.membership_id as string }, select: { user: { select: USER_SUMMARY_SELECT } } });
        const meta: PeerMeta = { name: personName(user?.user), muted: dto.muted === true, camera: dto.camera === true };
        await this.realtime.roomJoin(room, dto.connection_id, ctx.membership_id as string, { ...meta });
        this.realtime.subscribeConnection(dto.connection_id, [callTopic(callId)]);
        this.messaging.toCall(callId, 'call.peer.joined', { call_id: callId, peer_id: dto.connection_id, membership_id: ctx.membership_id, name: meta.name, media: { muted: meta.muted, camera: meta.camera } }, { replay: false });
        return {
            ok: true as const,
            peer_id: dto.connection_id,
            max_peers: MAX_MEDIA_PEERS,
            ice_servers: CALL_ICE_SERVERS,
            peers: peers.map((p) => {
                const m = p.meta as unknown as PeerMeta;
                return { peer_id: p.connection_id, membership_id: p.membership_id, name: m.name, media: { muted: !!m.muted, camera: !!m.camera } };
            }),
        };
    }

    /** Relay an SDP / ICE message to one peer of the same call. */
    async signal(ctx: OrgContext, callId: string, dto: MediaSignalInput) {
        await this.assertConnection(ctx, dto.connection_id);
        const peers = await this.realtime.roomMembers(callRoom(callId));
        if (!peers.some((p) => p.connection_id === dto.connection_id) || !peers.some((p) => p.connection_id === dto.to)) {
            throw new BadRequestException({ message: 'Both peers must be in the call', code: 'call_peer_not_found' });
        }
        this.realtime.toConnection(dto.to, 'messaging.call.signal', { call_id: callId, from: dto.connection_id, membership_id: ctx.membership_id, description: dto.description ?? null, candidate: dto.candidate ?? null });
        return { ok: true };
    }

    async state(ctx: OrgContext, callId: string, dto: MediaStateInput) {
        await this.assertConnection(ctx, dto.connection_id);
        const room = callRoom(callId);
        const me = (await this.realtime.roomMembers(room)).find((p) => p.connection_id === dto.connection_id);
        if (!me) return { ok: false };
        await this.realtime.roomUpdate(room, dto.connection_id, { ...me.meta, muted: dto.muted, camera: dto.camera });
        this.messaging.toCall(callId, 'call.peer.state', { call_id: callId, peer_id: dto.connection_id, membership_id: ctx.membership_id, muted: dto.muted, camera: dto.camera }, { replay: false });
        return { ok: true };
    }

    /** Stop media in this tab. The participant row is closed by REST leave (the app calls it) or when the member's last media tab closes. */
    async leave(ctx: OrgContext, callId: string, dto: MediaLeaveInput) {
        await this.assertConnection(ctx, dto.connection_id);
        const left = await this.realtime.roomLeave(callRoom(callId), dto.connection_id);
        this.realtime.unsubscribeConnection(dto.connection_id, [callTopic(callId)]);
        if (left) this.messaging.toCall(callId, 'call.peer.left', { call_id: callId, peer_id: dto.connection_id, membership_id: ctx.membership_id }, { replay: false });
        return { ok: true };
    }
}
