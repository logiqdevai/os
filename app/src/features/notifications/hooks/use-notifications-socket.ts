import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { environments } from "@/config/environments";
import { ApiRoutes } from "@/config/api/routes";
import { getAuthStoreState, useAuthStore } from "@/stores/auth";
import { NOTIFICATIONS_KEY } from "./use-notifications";

/**
 * One Socket.IO connection to `/notifications` for the signed-in member. The server only says "your inbox changed"
 * (new notifications, or read / archive state changed on another tab or device); the app then refetches the inbox
 * queries it has open, so badge counts and the inbox stay live without polling. Mounted once in the app shell.
 */
export function useNotificationsSocket(enabled: boolean) {
    const qc = useQueryClient();
    // Only whether we are signed in: the auth callback reads the latest token on every (re)connect.
    const hasToken = useAuthStore((s) => !!s.access_token);
    const organizationId = useAuthStore((s) => s.organization_id);

    useEffect(() => {
        if (!enabled || !hasToken || !organizationId) return;
        const url = environments.API_URL.replace(/\/+$/, "") + ApiRoutes.notifications.socket_namespace;
        const socket = io(url, {
            auth: (cb) => cb({ token: getAuthStoreState().access_token, organization_id: getAuthStoreState().organization_id }),
            transports: ["websocket", "polling"],
            reconnectionDelayMax: 30_000,
        });
        const refresh = () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
        let firstConnect = true;
        socket.on("notifications.changed", refresh);
        // After a reconnect, catch up on anything missed while the socket was down.
        socket.on("ready", () => {
            if (!firstConnect) refresh();
            firstConnect = false;
        });
        return () => {
            socket.removeAllListeners();
            socket.disconnect();
        };
    }, [enabled, hasToken, organizationId, qc]);
}
