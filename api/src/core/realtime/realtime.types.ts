import type { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/**
 * Topics are the unit of fan-out. A connection subscribes to topics; a publisher writes to one topic and every
 * subscribed connection on every API instance receives the event (Redis pub/sub). Name resource topics
 * `<module>.<resource>:<id>` (e.g. `messaging.channel:<uuid>`), so modules never collide.
 */
export const RealtimeTopics = {
    /** Every open tab / device of one organization member. */
    member: (membershipId: string) => `member:${membershipId}`,
    /** Every connected member of an organization (presence-style broadcasts; keep payloads non-private). */
    organization: (organizationId: string) => `org:${organizationId}`,
    /** One connection (one tab): targeted delivery, e.g. WebRTC signaling. */
    connection: (connectionId: string) => `conn:${connectionId}`,
    /** A record that several members watch (a channel, a call, a task…). */
    resource: (kind: string, id: string) => `${kind}:${id}`,
} as const;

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

/** Internal control events, handled by the connection itself and never sent to the client. */
export const CONTROL_SUBSCRIBE = 'realtime.control.subscribe';
export const CONTROL_UNSUBSCRIBE = 'realtime.control.unsubscribe';
