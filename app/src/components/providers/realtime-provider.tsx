import { createContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import { RealtimeClient, type RealtimeClientOptions, type RealtimeReady, type RealtimeSource, type RealtimeStatus } from "@/lib/realtime/realtime-client";
import { SharedRealtimeSource } from "@/lib/realtime/shared-realtime";
import { getAuthStoreState, isLoggedIn, useAuthStore } from "@/stores/auth";

export interface RealtimeContextValue {
    client: RealtimeSource | null;
    status: RealtimeStatus;
    /** Set while the stream is open: `connection_id` identifies this browser's stream to the API (channel preview, call media). */
    ready: RealtimeReady | null;
}

/** The user id inside the JWT (scopes the stream shared between tabs); null when it cannot be read. */
function tokenSubject(token: string | null): string | null {
    try {
        const payload = JSON.parse(atob((token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { id?: string; sub?: string };
        return payload.id ?? payload.sub ?? null;
    } catch {
        return null;
    }
}

export const RealtimeContext = createContext<RealtimeContextValue>({ client: null, status: "closed", ready: null });

/**
 * The realtime stream (SSE) for the signed-in member and organization, shared by every module through `useRealtimeEvent`,
 * `useRealtimeResync` and `useRealtime`. Mounted once in the app shell. One stream per browser: the tabs share it (see
 * SharedRealtimeSource), so open tabs never use up the browser's per-host connection limit.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
    const signedIn = useAuthStore((s) => !!s.access_token);
    const userId = useAuthStore((s) => tokenSubject(s.access_token));
    const organizationId = useAuthStore((s) => s.organization_id);
    const [state, setState] = useState<Pick<RealtimeContextValue, "status" | "ready">>({ status: "closed", ready: null });

    const client = useMemo(() => {
        // No organization in the store (e.g. the account had no default yet at sign-in) means the API's default
        // organization, exactly as for REST calls: the stream still opens.
        if (!signedIn) return null;
        const options: RealtimeClientOptions = {
            url: environments.API_URL.replace(/\/+$/, "") + ApiRoutes.realtime.stream,
            headers: () => {
                const auth = getAuthStoreState();
                if (!auth.access_token || !isLoggedIn(auth)) return null;
                return { Authorization: `Bearer ${auth.access_token}`, ...(auth.organization_id && { "X-Organization-Id": auth.organization_id }), "X-Lq-Client": "web-app" };
            },
        };
        return SharedRealtimeSource.supported() ? new SharedRealtimeSource(`${userId ?? "me"}:${organizationId ?? "default"}`, options) : new RealtimeClient(options);
    }, [signedIn, userId, organizationId]);

    useEffect(() => {
        if (!client) return;
        const off = client.onStatus((status, ready) => setState({ status, ready }));
        client.start();
        return () => {
            off();
            client.stop();
            setState({ status: "closed", ready: null });
        };
    }, [client]);

    const value = useMemo(() => ({ client, ...state }), [client, state]);
    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
