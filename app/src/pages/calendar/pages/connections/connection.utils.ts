import { formatDistanceToNow, parseISO } from "date-fns";
import type { CalendarConnection } from "@/features/calendar/interfaces/calendar.interfaces";

export const CONNECTION_STATUS_VARIANT: Record<CalendarConnection["status"], "success" | "warning" | "danger" | "secondary"> = {
    ACTIVE: "success",
    PENDING_AUTH: "warning",
    PAUSED: "secondary",
    ERROR: "danger",
    DISCONNECTED: "secondary",
};

export const ago = (d: string | null) => (d ? formatDistanceToNow(parseISO(d), { addSuffix: true }) : "never");

