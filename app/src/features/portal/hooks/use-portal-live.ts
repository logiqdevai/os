import { useEffect } from "react";
import type { Query } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import { useLiveRefresh } from "@/hooks/use-live-data";
import { getAuthStoreState, useAuthStore } from "@/stores/auth";
import { usePortalStore } from "@/stores/portal";

/** Portal queries ("portal", "portal-memberships"…), except messages the client is still sending. */
function isPortalQuery(query: Query) {
    const root = query.queryKey[0];
    return typeof root === "string" && root.startsWith("portal") && root !== "portal-outbox" && query.meta?.live !== false;
}

/**
 * Live customer portal: one Socket.IO connection to the `/portal` namespace (the portal user's token and open company).
 * When the agency, an AI agent, automation or another person of the company changes anything, the API sends
 * `data.changed` (no data) and the portal queries on screen are refetched through REST, which applies the portal's
 * visibility rules. After a reconnect everything is refetched, in case changes were missed. Mounted once in the portal shell.
 */
export function usePortalLive() {
    const refresh = useLiveRefresh(isPortalQuery);
    const token = useAuthStore((s) => s.access_token);
    const membershipId = usePortalStore((s) => s.membership_id);
    const signedIn = !!token;

    useEffect(() => {
        if (!signedIn || !membershipId) return;
        const url = environments.API_URL.replace(/\/+$/, "") + ApiRoutes.portal.customer.socket_namespace;
        const socket = io(url, {
            auth: (cb) => cb({ token: getAuthStoreState().access_token, portal_membership_id: membershipId }),
            transports: ["websocket", "polling"],
            reconnectionDelayMax: 10_000,
        });
        let firstReady = true;
        socket.on("ready", () => {
            if (!firstReady) refresh();
            firstReady = false;
        });
        socket.on("data.changed", refresh);
        return () => {
            socket.removeAllListeners();
            socket.disconnect();
        };
    }, [signedIn, membershipId, refresh]);
}
