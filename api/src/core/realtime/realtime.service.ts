import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { RealtimeBus } from './realtime-bus';
import {
    CONTROL_SUBSCRIBE, CONTROL_UNSUBSCRIBE, PublishOptions, RealtimeConnection, RealtimeEnvelope, RealtimeTopicResolver, RealtimeTopics,
} from './realtime.types';

/** How a connection writes to its client (the SSE response). */
export interface RealtimeSink {
    send(envelope: RealtimeEnvelope): void;
    /** Comment line that keeps proxies from closing an idle stream. */
    ping(): void;
}

interface LocalConnection extends RealtimeConnection {
    topics: Set<string>;
    sink: RealtimeSink;
    unsubscribers: Map<string, () => void>;
    heartbeat: NodeJS.Timeout;
}

/** Proxies (Caddy, nginx, Cloudflare) close idle streams after ~60–100 s; a ping every 20 s keeps them open. */
const HEARTBEAT_MS = 20_000;
/** A connection whose instance stopped refreshing it (crash) counts as gone after this. */
const LIVENESS_TTL_MS = 60_000;
const connKey = (id: string) => `rt:conn:${id}`;
const roomKey = (room: string) => `rt:room:${room}`;
const connRoomsKey = (id: string) => `rt:conn-rooms:${id}`;
const ROOM_TTL_MS = 12 * 60 * 60_000;

/** One connection in a room. */
export interface RoomEntry {
    connection_id: string;
    membership_id: string;
    meta: Record<string, unknown>;
}
const memberConnsKey = (membershipId: string) => `rt:member-conns:${membershipId}`;

type Listener<T> = (value: T) => void | Promise<void>;

/**
 * Realtime layer for every module (server → client push over Server-Sent Events).
 *
 * Publish: `toMembers(ids, event, data)`, `toOrganization(orgId, …)`, `toTopic(RealtimeTopics.resource('tasks.task', id), …)`,
 * `toConnection(connectionId, …)`. Events are delivered to every subscribed connection on every API instance
 * (Redis pub/sub) and, unless `{ replay: false }`, kept for Last-Event-ID resume.
 *
 * Subscriptions: each connection always gets its member, organization and connection topics, plus whatever the
 * registered resolvers return (`registerTopicResolver`). Later changes (joined a channel, watching a record) go through
 * `subscribeMembers` / `subscribeConnection`, which reach the right connections wherever they live.
 *
 * Never put data in an event that the receiving member may not read: publish ids / summaries to wide topics and let
 * clients refetch through REST (permission checked), or publish full records only to topics whose subscribers were
 * authorized for them (e.g. channel members).
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
    private readonly logger = new Logger(RealtimeService.name);
    private readonly connections = new Map<string, LocalConnection>();
    private readonly resolvers: RealtimeTopicResolver[] = [];
    private readonly openListeners: Listener<RealtimeConnection>[] = [];
    private readonly closeListeners: Listener<RealtimeConnection>[] = [];
    private readonly presenceListeners: Listener<{ organization_id: string; membership_id: string; online: boolean; connection: RealtimeConnection }>[] = [];
    private readonly roomLeaveListeners: Listener<{ room: string; entry: RoomEntry; connection: RealtimeConnection }>[] = [];
    /** In-process fallback of the connection registry and rooms (no Redis). */
    private readonly localOwners = new Map<string, { membership_id: string; organization_id: string }>();
    private readonly localRooms = new Map<string, Map<string, RoomEntry>>();
    private readonly localConnRoomSets = new Map<string, Set<string>>();

    constructor(private readonly bus: RealtimeBus) { }

    // ------------------------------------------------------------------------------------------------ publish

    toTopic(topic: string, event: string, data: unknown, options?: PublishOptions) {
        this.safe(this.bus.publish(topic, event, data, options));
    }

    toMembers(membershipIds: (string | null | undefined)[], event: string, data: unknown, options?: PublishOptions) {
        for (const id of new Set(membershipIds.filter((m): m is string => !!m))) this.toTopic(RealtimeTopics.member(id), event, data, options);
    }

    toOrganization(organizationId: string, event: string, data: unknown, options?: PublishOptions) {
        this.toTopic(RealtimeTopics.organization(organizationId), event, data, options);
    }

    /** One tab (signaling, acks). Never replayed. */
    toConnection(connectionId: string, event: string, data: unknown) {
        this.toTopic(RealtimeTopics.connection(connectionId), event, data, { replay: false });
    }

    // ------------------------------------------------------------------------------------------------ subscriptions

    registerTopicResolver(resolver: RealtimeTopicResolver) {
        this.resolvers.push(resolver);
    }

    /** Add topics to every open connection of these members (on any instance). */
    subscribeMembers(membershipIds: string[], topics: string[]) {
        if (topics.length) this.toMembers(membershipIds, CONTROL_SUBSCRIBE, { topics }, { replay: false });
    }

    unsubscribeMembers(membershipIds: string[], topics: string[]) {
        if (topics.length) this.toMembers(membershipIds, CONTROL_UNSUBSCRIBE, { topics }, { replay: false });
    }

    subscribeConnection(connectionId: string, topics: string[]) {
        if (topics.length) this.toTopic(RealtimeTopics.connection(connectionId), CONTROL_SUBSCRIBE, { topics }, { replay: false });
    }

    unsubscribeConnection(connectionId: string, topics: string[]) {
        if (topics.length) this.toTopic(RealtimeTopics.connection(connectionId), CONTROL_UNSUBSCRIBE, { topics }, { replay: false });
    }

    // ------------------------------------------------------------------------------------------------ lifecycle hooks

    onConnectionOpen(listener: Listener<RealtimeConnection>) {
        this.openListeners.push(listener);
    }

    /** Runs on the instance that held the connection, when the client goes away (tab closed, network lost). */
    onConnectionClose(listener: Listener<RealtimeConnection>) {
        this.closeListeners.push(listener);
    }

    /** A member's first connection opened (`online`) or their last one closed. Crashed instances are caught by `isMemberOnline`. */
    onMemberPresence(listener: Listener<{ organization_id: string; membership_id: string; online: boolean; connection: RealtimeConnection }>) {
        this.presenceListeners.push(listener);
    }

    // ------------------------------------------------------------------------------------------------ registry

    /** Who owns a connection id (any instance); null when it is closed or unknown. Use it to check ids sent by clients. */
    async connectionOwner(connectionId: string): Promise<{ membership_id: string; organization_id: string } | null> {
        const redis = this.bus.redis;
        if (!redis) return this.localOwners.get(connectionId) ?? null;
        const raw = await redis.get(connKey(connectionId)).catch(() => null);
        return raw ? (JSON.parse(raw) as { membership_id: string; organization_id: string }) : null;
    }

    /** The connection belongs to this caller (same member, same organization) and is still open. */
    async ownsConnection(ctx: OrgContext, connectionId: string | null | undefined) {
        if (!connectionId || !ctx.membership_id) return false;
        const owner = await this.connectionOwner(connectionId);
        return !!owner && owner.membership_id === ctx.membership_id && owner.organization_id === ctx.organization_id;
    }

    async isConnectionAlive(connectionId: string) {
        return !!(await this.connectionOwner(connectionId));
    }

    /** At least one live connection of this member on any instance. */
    async isMemberOnline(membershipId: string): Promise<boolean> {
        const redis = this.bus.redis;
        if (!redis) return [...this.connections.values()].some((c) => c.membership_id === membershipId);
        const count = await redis.zcount(memberConnsKey(membershipId), Date.now(), '+inf').catch(() => 0);
        return count > 0;
    }

    // ------------------------------------------------------------------------------------------------ rooms

    /**
     * Rooms: "which connections are in X right now" across instances (people in a call, viewers of a record), with a
     * small JSON meta per connection. Closed or crashed connections drop out automatically; `onRoomLeave` reports
     * connections that left because they disconnected.
     */
    async roomJoin(room: string, connectionId: string, membershipId: string, meta: Record<string, unknown> = {}) {
        const entry: RoomEntry = { connection_id: connectionId, membership_id: membershipId, meta };
        const redis = this.bus.redis;
        if (!redis) {
            this.localRoom(room).set(connectionId, entry);
            this.localConnRooms(connectionId).add(room);
            return;
        }
        await redis.multi()
            .hset(roomKey(room), connectionId, JSON.stringify(entry)).pexpire(roomKey(room), ROOM_TTL_MS)
            .sadd(connRoomsKey(connectionId), room).pexpire(connRoomsKey(connectionId), ROOM_TTL_MS)
            .exec();
    }

    async roomUpdate(room: string, connectionId: string, meta: Record<string, unknown>) {
        const current = (await this.roomMembers(room)).find((e) => e.connection_id === connectionId);
        if (current) await this.roomJoin(room, connectionId, current.membership_id, meta);
    }

    /** Remove a connection from a room; returns its entry when it was there. */
    async roomLeave(room: string, connectionId: string): Promise<RoomEntry | null> {
        const redis = this.bus.redis;
        if (!redis) {
            const entry = this.localRoom(room).get(connectionId) ?? null;
            this.localRoom(room).delete(connectionId);
            this.localConnRooms(connectionId).delete(room);
            return entry;
        }
        const [[, raw]] = (await redis.multi().hget(roomKey(room), connectionId).hdel(roomKey(room), connectionId).srem(connRoomsKey(connectionId), room).exec()) as [Error | null, string | null][];
        return raw ? (JSON.parse(raw) as RoomEntry) : null;
    }

    /** Live connections in a room (entries of closed connections are cleaned up on the way). */
    async roomMembers(room: string): Promise<RoomEntry[]> {
        const redis = this.bus.redis;
        if (!redis) return [...this.localRoom(room).values()].filter((e) => this.localOwners.has(e.connection_id));
        const all = Object.values(await redis.hgetall(roomKey(room))).map((raw) => JSON.parse(raw) as RoomEntry);
        const alive = await Promise.all(all.map((e) => this.isConnectionAlive(e.connection_id)));
        const dead = all.filter((_, i) => !alive[i]).map((e) => e.connection_id);
        if (dead.length) await redis.hdel(roomKey(room), ...dead).catch(() => undefined);
        return all.filter((_, i) => alive[i]);
    }

    /** One connection's entry in a room (null when it is not in it). */
    async roomEntry(room: string, connectionId: string): Promise<RoomEntry | null> {
        const redis = this.bus.redis;
        if (!redis) return this.localRoom(room).get(connectionId) ?? null;
        const raw = await redis.hget(roomKey(room), connectionId);
        return raw ? (JSON.parse(raw) as RoomEntry) : null;
    }

    /** Empty a room (e.g. the call ended); returns who was in it. */
    async roomClear(room: string): Promise<RoomEntry[]> {
        const members = await this.roomMembers(room);
        const redis = this.bus.redis;
        if (!redis) {
            this.localRooms.delete(room);
            for (const e of members) this.localConnRooms(e.connection_id).delete(room);
        } else {
            const multi = redis.multi().del(roomKey(room));
            for (const e of members) multi.srem(connRoomsKey(e.connection_id), room);
            await multi.exec().catch(() => undefined);
        }
        return members;
    }

    /** Rooms a connection is in. */
    async roomsOf(connectionId: string): Promise<string[]> {
        const redis = this.bus.redis;
        if (!redis) return [...this.localConnRooms(connectionId)];
        return redis.smembers(connRoomsKey(connectionId)).catch(() => []);
    }

    /** A connection left a room because it disconnected (runs on the instance that held the connection). */
    onRoomLeave(listener: Listener<{ room: string; entry: RoomEntry; connection: RealtimeConnection }>) {
        this.roomLeaveListeners.push(listener);
    }

    private localRoom(room: string) {
        let r = this.localRooms.get(room);
        if (!r) { r = new Map(); this.localRooms.set(room, r); }
        return r;
    }

    private localConnRooms(connectionId: string) {
        let r = this.localConnRoomSets.get(connectionId);
        if (!r) { r = new Set(); this.localConnRoomSets.set(connectionId, r); }
        return r;
    }

    // ------------------------------------------------------------------------------------------------ connections (SSE controller)

    /**
     * Open a stream for this member. Replays missed events after `lastEventId` when it can; `ready.replayed` tells the
     * client whether its caches are still complete (false → reload what is on screen).
     */
    async open(ctx: OrgContext, sink: RealtimeSink, lastEventId?: string | null): Promise<RealtimeConnection> {
        const membershipId = ctx.membership_id as string;
        const id = randomUUID();
        const wasOnline = await this.isMemberOnline(membershipId);
        const extra = (await Promise.all(this.resolvers.map((r) => r(ctx).catch((e: Error) => { this.logger.warn(`topic resolver failed: ${e.message}`); return []; })))).flat();
        const conn: LocalConnection = {
            id,
            organization_id: ctx.organization_id,
            membership_id: membershipId,
            ctx,
            topics: new Set(),
            sink,
            unsubscribers: new Map(),
            heartbeat: setInterval(() => this.beat(conn), HEARTBEAT_MS),
        };
        this.connections.set(id, conn);
        const base = [RealtimeTopics.member(membershipId), RealtimeTopics.organization(ctx.organization_id), RealtimeTopics.connection(id)];
        // Subscribe before replaying, so nothing published meanwhile is lost (duplicates are harmless: clients upsert by id).
        for (const topic of [...base, ...extra]) this.addTopic(conn, topic);
        await this.register(conn);

        let replayed = false;
        try {
            if (lastEventId) {
                const { events, complete } = await this.bus.replay([...conn.topics], lastEventId);
                for (const e of events) sink.send(e);
                replayed = complete;
            }
            sink.send({ id: null, topic: '', event: 'realtime.ready', data: { connection_id: id, membership_id: membershipId, replayed } });
        } catch {
            // The client went away while we were catching it up.
            await this.close(id);
            return conn;
        }

        for (const l of this.openListeners) this.run(l, conn);
        if (!wasOnline) for (const l of this.presenceListeners) this.run(l, { organization_id: conn.organization_id, membership_id: membershipId, online: true, connection: conn });
        return conn;
    }

    async close(connectionId: string) {
        const conn = this.connections.get(connectionId);
        if (!conn) return;
        this.connections.delete(connectionId);
        clearInterval(conn.heartbeat);
        for (const off of conn.unsubscribers.values()) off();
        conn.unsubscribers.clear();
        await this.unregister(conn);
        for (const room of await this.roomsOf(conn.id)) {
            const entry = await this.roomLeave(room, conn.id).catch(() => null);
            if (entry) for (const l of this.roomLeaveListeners) await this.run(l, { room, entry, connection: conn });
        }
        this.localConnRoomSets.delete(conn.id);
        for (const l of this.closeListeners) await this.run(l, conn);
        if (!(await this.isMemberOnline(conn.membership_id))) {
            for (const l of this.presenceListeners) await this.run(l, { organization_id: conn.organization_id, membership_id: conn.membership_id, online: false, connection: conn });
        }
    }

    private addTopic(conn: LocalConnection, topic: string) {
        if (conn.unsubscribers.has(topic)) return;
        conn.topics.add(topic);
        conn.unsubscribers.set(topic, this.bus.subscribe(topic, (e) => this.deliver(conn, e)));
    }

    private removeTopic(conn: LocalConnection, topic: string) {
        conn.unsubscribers.get(topic)?.();
        conn.unsubscribers.delete(topic);
        conn.topics.delete(topic);
    }

    private deliver(conn: LocalConnection, e: RealtimeEnvelope) {
        if (e.event === CONTROL_SUBSCRIBE || e.event === CONTROL_UNSUBSCRIBE) {
            // Control events only count on the connection's own member / connection topic.
            if (e.topic !== RealtimeTopics.member(conn.membership_id) && e.topic !== RealtimeTopics.connection(conn.id)) return;
            const topics = ((e.data as { topics?: unknown })?.topics ?? []) as unknown[];
            for (const t of topics) if (typeof t === 'string') (e.event === CONTROL_SUBSCRIBE ? this.addTopic(conn, t) : this.removeTopic(conn, t));
            return;
        }
        try {
            conn.sink.send(e);
        } catch {
            void this.close(conn.id);
        }
    }

    private beat(conn: LocalConnection) {
        try {
            conn.sink.ping();
        } catch {
            void this.close(conn.id);
            return;
        }
        void this.register(conn);
    }

    private async register(conn: LocalConnection) {
        const owner = { membership_id: conn.membership_id, organization_id: conn.organization_id };
        const redis = this.bus.redis;
        if (!redis) {
            this.localOwners.set(conn.id, owner);
            return;
        }
        const now = Date.now();
        await redis
            .multi()
            .set(connKey(conn.id), JSON.stringify(owner), 'PX', LIVENESS_TTL_MS)
            .zadd(memberConnsKey(conn.membership_id), now + LIVENESS_TTL_MS, conn.id)
            .zremrangebyscore(memberConnsKey(conn.membership_id), '-inf', now)
            .pexpire(memberConnsKey(conn.membership_id), LIVENESS_TTL_MS)
            .exec()
            .catch((e: Error) => this.logger.warn(`realtime register failed: ${e.message}`));
    }

    private async unregister(conn: LocalConnection) {
        const redis = this.bus.redis;
        if (!redis) {
            this.localOwners.delete(conn.id);
            return;
        }
        await redis.multi().del(connKey(conn.id)).zrem(memberConnsKey(conn.membership_id), conn.id).exec().catch(() => undefined);
    }

    private async run<T>(listener: Listener<T>, value: T) {
        try {
            await listener(value);
        } catch (error) {
            this.logger.warn(`realtime listener failed: ${(error as Error).message}`);
        }
    }

    private safe(p: Promise<unknown>) {
        p.catch((error: Error) => this.logger.warn(`realtime publish failed: ${error.message}`));
    }

    async onModuleDestroy() {
        await Promise.allSettled([...this.connections.keys()].map((id) => this.close(id)));
    }
}
