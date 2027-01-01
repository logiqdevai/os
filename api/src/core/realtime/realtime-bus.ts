import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis, { RedisOptions } from 'ioredis';
import { REDIS_OPTIONS } from '@/core/databases/redis/redis.constants';
import type { PublishOptions, RealtimeEnvelope } from './interfaces/realtime.interface';

type Handler = (envelope: RealtimeEnvelope) => void;

const CHANNEL_PREFIX = 'rt:t:';
const STREAM_PREFIX = 'rt:s:';
/** Events kept per topic for resume after a reconnect, and for how long. Older gaps make the client resync. */
const STREAM_MAX_LEN = 1000;
export const REPLAY_WINDOW_MS = 60 * 60_000;
const REPLAY_PAGE = 1000;

/** `<ms>-<seq>` ids (Redis stream ids) compare by number, not as strings. */
export function compareEventIds(a: string, b: string) {
    const [am, as] = a.split('-').map(Number);
    const [bm, bs] = b.split('-').map(Number);
    return am - bm || as - bs;
}

/**
 * Transport of the realtime layer. With REDIS_URL: every publish goes to a Redis pub/sub channel per topic, so it
 * reaches subscribers on every API instance (horizontal scaling, no sticky sessions), and replayable events are also
 * appended to a capped Redis stream per topic for Last-Event-ID resume. Each instance subscribes to a topic once,
 * however many local connections need it (reference counted). Without Redis (local dev) the same API runs in-process.
 */
@Injectable()
export class RealtimeBus implements OnModuleDestroy {
    private readonly logger = new Logger(RealtimeBus.name);
    private readonly pub: Redis | null = null;
    private readonly sub: Redis | null = null;
    private readonly handlers = new Map<string, Set<Handler>>();
    /** In-process fallback: recent replayable events per topic. */
    private readonly memory = new Map<string, RealtimeEnvelope[]>();
    private seq = 0;

    constructor(@Inject(REDIS_OPTIONS) options: RedisOptions | null) {
        if (!options) {
            this.logger.warn('REDIS_URL is not set: realtime runs in-process (single API instance only)');
            return;
        }
        this.pub = new Redis({ ...options, maxRetriesPerRequest: 2 });
        // Subscriber connection: ioredis re-subscribes every channel after a reconnect.
        this.sub = new Redis({ ...options, maxRetriesPerRequest: null });
        this.pub.on('error', (e) => this.logger.warn(`redis publisher: ${e.message}`));
        this.sub.on('error', (e) => this.logger.warn(`redis subscriber: ${e.message}`));
        this.sub.on('message', (channel: string, raw: string) => {
            try {
                const { id, event, data } = JSON.parse(raw) as Omit<RealtimeEnvelope, 'topic'>;
                this.dispatch({ id, topic: channel.slice(CHANNEL_PREFIX.length), event, data });
            } catch (error) {
                this.logger.warn(`bad realtime message on ${channel}: ${(error as Error).message}`);
            }
        });
    }

    /** Redis client for small shared state of the realtime layer (connection registry, presence); null in-process. */
    get redis(): Redis | null {
        return this.pub;
    }

    async publish(topic: string, event: string, data: unknown, options: PublishOptions = {}): Promise<void> {
        const replay = options.replay !== false;
        if (!this.pub) {
            const envelope: RealtimeEnvelope = { id: replay ? `${Date.now()}-${this.seq++}` : null, topic, event, data };
            if (replay) this.remember(envelope);
            this.dispatch(envelope);
            return;
        }
        let id: string | null = null;
        if (replay) {
            const key = STREAM_PREFIX + topic;
            id = await this.pub.xadd(key, 'MAXLEN', '~', String(STREAM_MAX_LEN), '*', 'e', event, 'd', JSON.stringify(data));
            void this.pub.pexpire(key, REPLAY_WINDOW_MS).catch(() => undefined);
        }
        await this.pub.publish(CHANNEL_PREFIX + topic, JSON.stringify({ id, event, data }));
    }

    /** Listen to a topic on this instance. Returns the unsubscribe function. */
    subscribe(topic: string, handler: Handler): () => void {
        let set = this.handlers.get(topic);
        if (!set) {
            set = new Set();
            this.handlers.set(topic, set);
            this.sub?.subscribe(CHANNEL_PREFIX + topic).catch((e: Error) => this.logger.warn(`subscribe ${topic}: ${e.message}`));
        }
        set.add(handler);
        return () => {
            const current = this.handlers.get(topic);
            if (!current) return;
            current.delete(handler);
            if (current.size) return;
            this.handlers.delete(topic);
            this.sub?.unsubscribe(CHANNEL_PREFIX + topic).catch(() => undefined);
        };
    }

    /**
     * Replayable events of these topics published after `afterId`, oldest first. `complete` is false when events may
     * have been trimmed (too old, or more than the stream keeps): the client must then reload its data instead.
     */
    async replay(topics: string[], afterId: string): Promise<{ events: RealtimeEnvelope[]; complete: boolean }> {
        const [ms] = afterId.split('-').map(Number);
        if (!Number.isFinite(ms) || Date.now() - ms > REPLAY_WINDOW_MS) return { events: [], complete: false };
        let complete = true;
        const events: RealtimeEnvelope[] = [];
        if (!this.pub) {
            for (const topic of topics) events.push(...(this.memory.get(topic) ?? []).filter((e) => e.id && compareEventIds(e.id, afterId) > 0));
        } else {
            const pipeline = this.pub.pipeline();
            for (const topic of topics) pipeline.xrange(STREAM_PREFIX + topic, afterId, '+', 'COUNT', REPLAY_PAGE);
            const results = (await pipeline.exec()) ?? [];
            results.forEach(([error, rows], i) => {
                if (error) { complete = false; return; }
                const entries = rows as [string, string[]][];
                if (entries.length >= REPLAY_PAGE) complete = false;
                for (const [id, fields] of entries) {
                    if (id === afterId) continue;
                    const field = (name: string) => fields[fields.indexOf(name) + 1];
                    events.push({ id, topic: topics[i], event: field('e'), data: JSON.parse(field('d')) });
                }
            });
        }
        events.sort((a, b) => compareEventIds(a.id as string, b.id as string));
        return { events, complete };
    }

    private dispatch(envelope: RealtimeEnvelope) {
        const set = this.handlers.get(envelope.topic);
        if (!set) return;
        for (const handler of [...set]) {
            try {
                handler(envelope);
            } catch (error) {
                this.logger.warn(`realtime handler failed: ${(error as Error).message}`);
            }
        }
    }

    private remember(envelope: RealtimeEnvelope) {
        const list = this.memory.get(envelope.topic) ?? [];
        list.push(envelope);
        const cutoff = Date.now() - REPLAY_WINDOW_MS;
        while (list.length > STREAM_MAX_LEN || (list[0] && Number((list[0].id as string).split('-')[0]) < cutoff)) list.shift();
        this.memory.set(envelope.topic, list);
    }

    async onModuleDestroy() {
        await Promise.allSettled([this.pub?.quit(), this.sub?.quit()]);
    }
}
