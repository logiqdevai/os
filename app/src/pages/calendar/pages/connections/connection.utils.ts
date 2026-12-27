import { formatDistanceToNow, parseISO } from "date-fns";
import type { CalendarConnection, CalendarProviderKey, SyncDirection } from "@/features/calendar/interfaces/calendar.interfaces";

export const DIRECTION_LABEL: Record<SyncDirection, string> = { TWO_WAY: "Two-way", PULL_ONLY: "Show in the app only", PUSH_ONLY: "Send from the app only" };

export const PROVIDERS: { id: CalendarProviderKey; label: string }[] = [
    { id: "GOOGLE", label: "Google Calendar" },
    { id: "MICROSOFT", label: "Microsoft 365 / Outlook" },
];

export const CONNECTION_STATUS: Record<CalendarConnection["status"], { label: string; variant: "success" | "warning" | "danger" | "secondary" }> = {
    ACTIVE: { label: "Connected", variant: "success" },
    PENDING_AUTH: { label: "Waiting for sign-in", variant: "warning" },
    PAUSED: { label: "Paused", variant: "secondary" },
    ERROR: { label: "Needs attention", variant: "danger" },
    DISCONNECTED: { label: "Disconnected", variant: "secondary" },
};

export const ago = (d: string | null) => (d ? formatDistanceToNow(parseISO(d), { addSuffix: true }) : "never");

/** A sync is running, or the first one has not finished yet. */
export const isSyncing = (c: Pick<CalendarConnection, "status" | "last_synced_at" | "last_run">) => c.last_run?.status === "RUNNING" || (c.status === "ACTIVE" && !c.last_synced_at);
