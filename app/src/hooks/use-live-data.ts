import { useEffect, useRef, useState } from "react";
import { useQueryClient, type Query } from "@tanstack/react-query";
import { useRealtimeEvent, useRealtimeResync } from "@/hooks/use-realtime";

/** Organization topic event from the API (core/realtime/data-changes.service.ts): these tables changed. */
interface DataChangedEvent {
    tables: string[];
}

/** Let a burst of changes (one save writes several tables) land before refetching. */
const SETTLE_MS = 150;
/** At most one refresh this often while changes keep coming (a trailing refresh always follows the last change). */
const MIN_GAP_MS = 1_500;
/**
 * Query roots that never refresh on `data.changed`: they have their own live events (Messaging, notifications, the
 * assistant), belong to the signed-in person rather than the organization, or only show search results.
 */
const SKIP_ROOTS = new Set(["messaging", "notifications", "announcements", "assistant", "session", "my-mfa", "my-sessions", "my-organizations", "global-search"]);

function isLive(query: Query) {
    const root = query.queryKey[0];
    if (typeof root === "string" && (SKIP_ROOTS.has(root) || root.endsWith("-outbox"))) return false;
    return query.meta?.live !== false;
}

/**
 * Throttled refresh of the cached queries `isLive` accepts: refetches the ones on screen and marks the rest stale (they
 * reload when next shown). Call the returned function whenever the data may have changed. Refetches wait while this tab
 * has a mutation in flight (so they never undo an optimistic update) and while the tab is hidden (they run when it is
 * shown again). Shared by the agency app (useLiveData) and the customer portal (usePortalLive).
 */
export function useLiveRefresh(isLive: (query: Query) => boolean) {
    const qc = useQueryClient();
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastRun = useRef(0);
    const pendingWhileHidden = useRef(false);
    const filter = useRef(isLive);
    filter.current = isLive;

    const schedule = useRef(() => undefined as void);
    schedule.current = () => {
        if (document.visibilityState === "hidden") {
            pendingWhileHidden.current = true;
            return;
        }
        if (timer.current) return;
        const wait = Math.max(SETTLE_MS, lastRun.current + MIN_GAP_MS - Date.now());
        timer.current = setTimeout(() => {
            timer.current = null;
            if (qc.isMutating() > 0) {
                schedule.current();
                return;
            }
            lastRun.current = Date.now();
            void qc.invalidateQueries({ predicate: (q) => filter.current(q) }, { cancelRefetch: false });
        }, wait);
    };

    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState !== "visible" || !pendingWhileHidden.current) return;
            pendingWhileHidden.current = false;
            schedule.current();
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            document.removeEventListener("visibilitychange", onVisible);
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
        };
    }, []);

    const [trigger] = useState(() => () => schedule.current());
    return trigger;
}

/**
 * Live pages for every module: when anything in the organization changes — another person, the REST API, MCP or an AI
 * agent, automation, the customer portal — the API pushes `data.changed` and the queries on screen are refetched, so
 * nobody has to reload the page. A query opts out with `meta: { live: false }`. Mounted once in the app shell.
 */
export function useLiveData() {
    const refresh = useLiveRefresh(isLive);
    useRealtimeEvent<DataChangedEvent>("data.changed", refresh);
    // The stream dropped and missed events could not be replayed: changes may have been missed.
    useRealtimeResync(refresh);
}
