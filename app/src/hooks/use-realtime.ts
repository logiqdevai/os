import { useContext, useEffect, useRef } from "react";
import { RealtimeContext, type RealtimeContextValue } from "@/components/providers/realtime-provider";
import type { RealtimeReady } from "@/lib/realtime/realtime-client";

/** Stream status, this tab's connection id (`ready.connection_id`) and the client. */
export function useRealtime(): RealtimeContextValue & { connected: boolean } {
    const ctx = useContext(RealtimeContext);
    return { ...ctx, connected: ctx.status === "open" };
}

/**
 * Run `handler` for every `<module>.<event>` pushed by the API. The latest handler is always used, so it may close over
 * state without re-subscribing. Update TanStack Query caches here (patch for full payloads, invalidate for signals).
 */
export function useRealtimeEvent<T = unknown>(event: string, handler: (data: T) => void, enabled = true) {
    const { client } = useContext(RealtimeContext);
    const ref = useRef(handler);
    ref.current = handler;
    useEffect(() => {
        if (!client || !enabled) return;
        return client.on(event, (data) => ref.current(data as T));
    }, [client, event, enabled]);
}

/**
 * Called each time the stream (re)opens without a complete replay of what was missed (first connect after a drop, long
 * offline, server restart): refetch whatever this module shows live. Not called on the very first connect of the page.
 */
export function useRealtimeResync(handler: (ready: RealtimeReady) => void) {
    const { client } = useContext(RealtimeContext);
    const ref = useRef(handler);
    ref.current = handler;
    useEffect(() => {
        if (!client) return;
        let opened = client.status === "open";
        return client.onStatus((status, ready) => {
            if (status !== "open" || !ready) return;
            if (opened && !ready.replayed) ref.current(ready);
            opened = true;
        });
    }, [client]);
}
