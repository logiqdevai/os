import { createContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import { RealtimeClient, type RealtimeReady, type RealtimeStatus } from "@/lib/realtime/realtime-client";
import { getAuthStoreState, isLoggedIn, useAuthStore } from "@/stores/auth";

export interface RealtimeContextValue {
    client: RealtimeClient | null;
    status: RealtimeStatus;
    /** Set while the stream is open: `connection_id` identifies this tab to the API (watching, call media). */
    ready: RealtimeReady | null;
}

export const RealtimeContext = createContext<RealtimeContextValue>({ client: null, status: "closed", ready: null });

/**
 * One realtime stream (SSE) per signed-in tab and organization, shared by every module through `useRealtimeEvent`,
 * `useRealtimeResync` and `useRealtime`. Mounted once in the app shell.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
    const signedIn = useAuthStore((s) => !!s.access_token);
    const organizationId = useAuthStore((s) => s.organization_id);
    const [state, setState] = useState<Pick<RealtimeContextValue, "status" | "ready">>({ status: "closed", ready: null });

    const client = useMemo(() => {
        if (!signedIn || !organizationId) return null;
        return new RealtimeClient({
            url: environments.API_URL.replace(/\/+$/, "") + ApiRoutes.realtime.stream,
            headers: () => {
                const auth = getAuthStoreState();
                if (!auth.access_token || !isLoggedIn(auth) || !auth.organization_id) return null;
                return { Authorization: `Bearer ${auth.access_token}`, "X-Organization-Id": auth.organization_id, "X-Lq-Client": "web-app" };
            },
        });
    }, [signedIn, organizationId]);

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
