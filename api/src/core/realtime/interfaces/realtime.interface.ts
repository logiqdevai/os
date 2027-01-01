import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** How a connection writes to its client (the SSE response). */
export interface RealtimeSink {
    send(envelope: RealtimeEnvelope): void;
    /** Comment line that keeps proxies from closing an idle stream. */
    ping(): void;
}

export interface LocalConnection extends RealtimeConnection {
    topics: Set<string>;
    sink: RealtimeSink;
    unsubscribers: Map<string, () => void>;
    heartbeat: NodeJS.Timeout;
}

/** One connection in a room. */
export interface RoomEntry {
    connection_id: string;
    membership_id: string;
    meta: Record<string, unknown>;
}

/** One delivered event. `id` is set for replayable events (Last-Event-ID resume), null for ephemeral ones (typing, signaling). */
export interface RealtimeEnvelope {
    id: string | null;
    topic: string;
    event: string;
    data: unknown;
}

export interface PublishOptions {
    /**
     * Keep the event for resume after a reconnect (default true). Ephemeral events (typing, WebRTC signaling, presence
     * pings) pass false: they are delivered live only.
     */
    replay?: boolean;
}

/** An open stream of one member in one organization (one browser tab). Lives on the API instance that accepted it. */
export interface RealtimeConnection {
    readonly id: string;
    readonly organization_id: string;
    readonly membership_id: string;
    /** Context resolved when the stream opened (used for cleanup work on close, e.g. leaving a call). */
    readonly ctx: OrgContext;
    readonly topics: ReadonlySet<string>;
}

/** Returns extra topics a new connection should join (e.g. Messaging: the member's channels). */
export type RealtimeTopicResolver = (ctx: OrgContext) => Promise<string[]>;
