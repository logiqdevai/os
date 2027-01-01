import type { AttendeeResponse } from "@/features/calendar/interfaces/calendar.interfaces";

export const RESPONSE_VARIANT: Record<AttendeeResponse, "success" | "warning" | "danger" | "neutral"> = { ACCEPTED: "success", TENTATIVE: "warning", DECLINED: "danger", NEEDS_ACTION: "neutral" };
