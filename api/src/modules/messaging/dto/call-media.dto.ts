import { z } from 'zod';

export const connection = z.string().uuid();

/** Upper bound for one relayed SDP / ICE payload (a normal SDP is 2–8 kB). */
export const MAX_SIGNAL_BYTES = 64_000;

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
