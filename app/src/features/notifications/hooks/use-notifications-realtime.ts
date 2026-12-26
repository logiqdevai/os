import { useQueryClient } from "@tanstack/react-query";
import { useRealtimeEvent, useRealtimeResync } from "@/hooks/use-realtime";
import { NOTIFICATIONS_KEY } from "./use-notifications";

/**
 * Live inbox over the shared realtime stream. The server only says "your inbox changed" (new notifications, or read /
 * archive state changed in another tab or device); the app refetches the inbox queries it has open, so badge counts
 * and the inbox stay live without polling. After a reconnect that missed events, everything is refetched once.
 */
export function useNotificationsRealtime() {
    const qc = useQueryClient();
    const refresh = () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
    useRealtimeEvent("notifications.changed", refresh);
    useRealtimeResync(refresh);
}
