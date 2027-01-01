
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

/** Internal control events, handled by the connection itself and never sent to the client. */
export const CONTROL_SUBSCRIBE = 'realtime.control.subscribe';
export const CONTROL_UNSUBSCRIBE = 'realtime.control.unsubscribe';
