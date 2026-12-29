/**
 * Client of the API realtime stream (`GET /realtime/stream`, Server-Sent Events). Uses fetch instead of EventSource so
 * the bearer token and organization travel in headers (never in a URL). Keeps the last event id and resumes from it after
 * a drop (`?last_event_id=`: a query parameter, so no extra CORS header); reconnects with exponential backoff + jitter, at once when the browser comes back online.
 *
 * One client per signed-in tab (see RealtimeProvider). Modules listen by event name (`<module>.<event>`).
 */

export type RealtimeStatus = "connecting" | "open" | "closed";

export interface RealtimeReady {
    connection_id: string;
    membership_id: string;
    /** False when events may have been missed (first connect, long offline): reload what is on screen. */
    replayed: boolean;
}

type Handler = (data: unknown) => void;
type AnyListener = (event: string, data: unknown, id: string | null) => void;

/** What modules and the provider use: one tab's view of the realtime stream (direct or shared between tabs). */
export interface RealtimeSource {
    status: RealtimeStatus;
    ready: RealtimeReady | null;
    start(): void;
    stop(): void;
    on(event: string, handler: Handler): () => void;
    onStatus(listener: (status: RealtimeStatus, ready: RealtimeReady | null) => void): () => void;
}

export interface RealtimeClientOptions {
    url: string;
    /** Request headers, read on every (re)connect so a new token or organization is picked up. */
    headers: () => Record<string, string> | null;
}

/** Stream ids are `<ms>-<seq>` (Redis stream ids). */
export function compareEventIds(a: string, b: string): number {
    const [am, as = "0"] = a.split("-");
    const [bm, bs = "0"] = b.split("-");
    return Number(am) - Number(bm) || Number(as) - Number(bs);
}

const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
/** The server pings every 20 s; nothing for this long means the stream is dead even if the socket looks open. */
const STALL_MS = 50_000;

export class RealtimeClient implements RealtimeSource {
    private readonly handlers = new Map<string, Set<Handler>>();
    private readonly anyListeners = new Set<AnyListener>();
    private readonly statusListeners = new Set<(status: RealtimeStatus, ready: RealtimeReady | null) => void>();
    private abort: AbortController | null = null;
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    private stallTimer: ReturnType<typeof setTimeout> | null = null;
    private attempt = 0;
    private lastEventId: string | null = null;
    private stopped = true;
    status: RealtimeStatus = "closed";
    ready: RealtimeReady | null = null;

    private readonly options: RealtimeClientOptions;

    constructor(options: RealtimeClientOptions) {
        this.options = options;
    }

    start() {
        if (!this.stopped) return;
        this.stopped = false;
        window.addEventListener("online", this.reconnectNow);
        void this.connect();
    }

    stop() {
        this.stopped = true;
        window.removeEventListener("online", this.reconnectNow);
        this.clearTimers();
        this.abort?.abort();
        this.abort = null;
        this.setStatus("closed", null);
    }

    /** Listen to one event name. Returns the unsubscribe function. */
    on(event: string, handler: Handler): () => void {
        let set = this.handlers.get(event);
        if (!set) { set = new Set(); this.handlers.set(event, set); }
        set.add(handler);
        return () => { set?.delete(handler); };
    }

    /** Every event with its id (used to relay the stream to other tabs). */
    onAny(listener: AnyListener): () => void {
        this.anyListeners.add(listener);
        return () => { this.anyListeners.delete(listener); };
    }

    /** Resume point for the next connect (a tab taking over the shared stream continues where the last one stopped). */
    resumeFrom(id: string | null) {
        if (id && (!this.lastEventId || compareEventIds(id, this.lastEventId) > 0)) this.lastEventId = id;
    }

    onStatus(listener: (status: RealtimeStatus, ready: RealtimeReady | null) => void): () => void {
        this.statusListeners.add(listener);
        return () => { this.statusListeners.delete(listener); };
    }

    /** Retry at once when not connected (back online, or another tab needs the stream now). */
    reconnectNow = () => {
        if (this.stopped || this.status === "open" || this.status === "connecting") return;
        this.clearTimers();
        this.attempt = 0;
        void this.connect();
    };

    private async connect() {
        const headers = this.options.headers();
        if (!headers || this.stopped) return;
        this.abort?.abort();
        const abort = new AbortController();
        this.abort = abort;
        this.setStatus("connecting", null);
        try {
            const url = this.lastEventId ? `${this.options.url}?last_event_id=${encodeURIComponent(this.lastEventId)}` : this.options.url;
            const res = await fetch(url, {
                headers: { ...headers, Accept: "text/event-stream" },
                signal: abort.signal,
                cache: "no-store",
            });
            if (res.status === 401 || res.status === 403) {
                // Signed out / no access: the app's REST calls handle the redirect; retry slowly in case access comes back.
                this.scheduleRetry(MAX_BACKOFF_MS);
                return;
            }
            if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
            await this.read(res.body, abort);
        } catch {
            if (abort.signal.aborted && this.stopped) return;
        }
        if (this.abort === abort && !this.stopped) {
            this.setStatus("closed", null);
            this.scheduleRetry();
        }
    }

    private async read(body: ReadableStream<Uint8Array>, abort: AbortController) {
        const reader = body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        this.armStall(abort);
        for (;;) {
            const { value, done } = await reader.read();
            if (done) return;
            this.armStall(abort);
            buffer += decoder.decode(value, { stream: true });
            let index: number;
            while ((index = buffer.search(/\r?\n\r?\n/)) >= 0) {
                const block = buffer.slice(0, index);
                buffer = buffer.slice(index + (buffer[index] === "\r" ? 4 : 2));
                this.handleBlock(block);
            }
        }
    }

    private handleBlock(block: string) {
        let event = "message";
        let id: string | null = null;
        const data: string[] = [];
        for (const line of block.split(/\r?\n/)) {
            if (!line || line.startsWith(":")) continue;
            const colon = line.indexOf(":");
            const field = colon < 0 ? line : line.slice(0, colon);
            const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
            if (field === "event") event = value;
            else if (field === "data") data.push(value);
            else if (field === "id") id = value;
        }
        if (!data.length) return;
        let payload: unknown;
        try {
            payload = JSON.parse(data.join("\n"));
        } catch {
            return;
        }
        if (id) this.lastEventId = id;
        if (event === "realtime.ready") {
            this.attempt = 0;
            this.setStatus("open", payload as RealtimeReady);
            return;
        }
        for (const l of [...this.anyListeners]) l(event, payload, id);
        for (const handler of [...(this.handlers.get(event) ?? [])]) {
            try {
                handler(payload);
            } catch (error) {
                console.error(`[realtime] handler for ${event} failed`, error);
            }
        }
    }

    private armStall(abort: AbortController) {
        if (this.stallTimer) clearTimeout(this.stallTimer);
        this.stallTimer = setTimeout(() => abort.abort(), STALL_MS);
    }

    private scheduleRetry(min = 0) {
        if (this.stopped) return;
        const backoff = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** this.attempt);
        this.attempt += 1;
        const delay = Math.max(min, backoff / 2 + Math.random() * (backoff / 2));
        this.retryTimer = setTimeout(() => void this.connect(), delay);
    }

    private clearTimers() {
        if (this.retryTimer) clearTimeout(this.retryTimer);
        if (this.stallTimer) clearTimeout(this.stallTimer);
        this.retryTimer = null;
        this.stallTimer = null;
    }

    private setStatus(status: RealtimeStatus, ready: RealtimeReady | null) {
        if (status !== "open" && this.stallTimer) { clearTimeout(this.stallTimer); this.stallTimer = null; }
        this.status = status;
        this.ready = ready;
        for (const l of [...this.statusListeners]) l(status, ready);
    }
}
