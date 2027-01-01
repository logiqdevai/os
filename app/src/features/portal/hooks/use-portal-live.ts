import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import { getAuthStoreState, useAuthStore } from "@/stores/auth";
import { usePortalStore } from "@/stores/portal";
import { portalKey } from "./use-portal";

/**
 * Live thread of a portal request or conversation: one Socket.IO connection to the `/portal` namespace (the portal user's
 * token and open company). `thread.updated` carries no data: the thread and the navigation badges are refetched through
 * REST, which applies the visibility rules. The thread queries keep a slow poll as a fallback.
 */
export function usePortalThreadLive(target: { request_id?: string; conversation_id?: string }) {
    const qc = useQueryClient();
    const token = useAuthStore((s) => s.access_token);
    const membershipId = usePortalStore((s) => s.membership_id);
    const { request_id, conversation_id } = target;

    useEffect(() => {
        if (!token || !membershipId || (!request_id && !conversation_id)) return;
        const url = environments.API_URL.replace(/\/+$/, "") + ApiRoutes.portal.customer.socket_namespace;
        const socket = io(url, {
            auth: (cb) => cb({ token: getAuthStoreState().access_token, portal_membership_id: membershipId }),
            transports: ["websocket", "polling"],
            reconnectionDelayMax: 10_000,
        });
        const refresh = () => {
            if (request_id) qc.invalidateQueries({ queryKey: portalKey(membershipId, "request", request_id) });
            if (conversation_id) qc.invalidateQueries({ queryKey: portalKey(membershipId, "conversation", conversation_id) });
            qc.invalidateQueries({ queryKey: portalKey(membershipId, "attention") });
        };
        let firstReady = true;
        socket.on("ready", () => {
            socket.emit("thread.watch", { request_id, conversation_id });
            // After a reconnect, catch up on what changed while offline.
            if (!firstReady) refresh();
            firstReady = false;
        });
        socket.on("thread.updated", refresh);
        return () => {
            socket.removeAllListeners();
            socket.disconnect();
        };
    }, [token, membershipId, request_id, conversation_id, qc]);
}
