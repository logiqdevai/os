import { compareEventIds, RealtimeClient, type RealtimeClientOptions, type RealtimeReady, type RealtimeSource, type RealtimeStatus } from "./realtime-client";

type Handler = (data: unknown) => void;
type StatusListener = (status: RealtimeStatus, ready: RealtimeReady | null) => void;

type Message =
    | { type: "event"; event: string; data: unknown; id: string | null }
    | { type: "status"; status: RealtimeStatus; ready: RealtimeReady | null; last_id: string | null }
    | { type: "hello" };

/**
 * One realtime stream per browser instead of one per tab. Browsers allow only ~6 HTTP/1.1 connections per host, so a
 * stream per tab would starve every other API request once a few tabs are open. The tabs elect a leader with the Web
 * Locks API; the leader holds the only `RealtimeClient` and relays every event and status change to the other tabs over
 * a BroadcastChannel. When the leader tab closes, its lock is released and the next tab takes over, resuming from the
 * last event id it has seen. Without Web Locks / BroadcastChannel it falls back to a direct stream.
 *
 * All tabs share one `connection_id`: per-connection features (channel preview, call media) are handled by the tab that
 * uses them, since every tab receives the same events.
 */
export class SharedRealtimeSource implements RealtimeSource {
    status: RealtimeStatus = "closed";
    ready: RealtimeReady | null = null;
    private readonly handlers = new Map<string, Set<Handler>>();
    private readonly statusListeners = new Set<StatusListener>();
    private channel: BroadcastChannel | null = null;
    private client: RealtimeClient | null = null;
    private releaseLock: (() => void) | null = null;
    private lockAbort: AbortController | null = null;
    private lastId: string | null = null;
    private started = false;

    private readonly key: string;
    private readonly options: RealtimeClientOptions;

    /** `key` scopes the shared stream (user + organization): tabs of another account or organization never share it. */
    constructor(key: string, options: RealtimeClientOptions) {
        this.key = key;
        this.options = options;
    }

    static supported() {
        return typeof navigator !== "undefined" && !!navigator.locks && typeof BroadcastChannel !== "undefined";
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.channel = new BroadcastChannel(`lq-realtime:${this.key}`);
        this.channel.onmessage = (e: MessageEvent<Message>) => this.onMessage(e.data);
        this.channel.postMessage({ type: "hello" } satisfies Message);
        document.addEventListener("visibilitychange", this.onVisible);
        this.lockAbort = new AbortController();
        navigator.locks
            .request(`lq-realtime:${this.key}`, { signal: this.lockAbort.signal }, () => new Promise<void>((release) => {
                if (!this.started) return release();
                this.releaseLock = release;
                this.lead();
            }))
            .catch(() => undefined); // aborted on stop
    }

    stop() {
        this.started = false;
        document.removeEventListener("visibilitychange", this.onVisible);
        this.lockAbort?.abort();
        this.client?.stop();
        this.client = null;
        this.releaseLock?.();
        this.releaseLock = null;
        this.channel?.close();
        this.channel = null;
        this.setStatus("closed", null);
    }

    on(event: string, handler: Handler): () => void {
        let set = this.handlers.get(event);
        if (!set) { set = new Set(); this.handlers.set(event, set); }
        set.add(handler);
        return () => { set?.delete(handler); };
    }

    onStatus(listener: StatusListener): () => void {
        this.statusListeners.add(listener);
        return () => { this.statusListeners.delete(listener); };
    }

    private onVisible = () => {
        if (document.visibilityState === "visible" && !this.client && this.status !== "open") this.channel?.postMessage({ type: "hello" } satisfies Message);
    };

    /** This tab holds the lock: open the stream and relay it. */
    private lead() {
        const client = new RealtimeClient(this.options);
        this.client = client;
        client.resumeFrom(this.lastId);
        client.onAny((event, data, id) => {
            this.track(id);
            this.channel?.postMessage({ type: "event", event, data, id } satisfies Message);
            this.dispatch(event, data);
        });
        client.onStatus((status, ready) => {
            this.channel?.postMessage({ type: "status", status, ready, last_id: this.lastId } satisfies Message);
            this.setStatus(status, ready);
        });
        client.start();
    }

    private onMessage(m: Message) {
        if (m.type === "hello") {
            // A new tab, or one shown again: tell it the current state (only the leader has a client). A hidden leader's
            // retry timer is throttled by the browser, so a tab that needs the stream makes it retry now.
            this.client?.reconnectNow();
            if (this.client) this.channel?.postMessage({ type: "status", status: this.status, ready: this.ready, last_id: this.lastId } satisfies Message);
            return;
        }
        if (this.client) return; // the leader is the source, never a follower
        if (m.type === "event") {
            this.track(m.id);
            this.dispatch(m.event, m.data);
        } else {
            this.track(m.last_id);
            this.setStatus(m.status, m.ready);
        }
    }

    private track(id: string | null) {
        if (id && (!this.lastId || compareEventIds(id, this.lastId) > 0)) this.lastId = id;
    }

    private dispatch(event: string, data: unknown) {
        for (const handler of [...(this.handlers.get(event) ?? [])]) {
            try {
                handler(data);
            } catch (error) {
                console.error(`[realtime] handler for ${event} failed`, error);
            }
        }
    }

    private setStatus(status: RealtimeStatus, ready: RealtimeReady | null) {
        if (status === this.status && ready?.connection_id === this.ready?.connection_id && ready?.replayed === this.ready?.replayed) return;
        this.status = status;
        this.ready = ready;
        for (const l of [...this.statusListeners]) l(status, ready);
    }
}
