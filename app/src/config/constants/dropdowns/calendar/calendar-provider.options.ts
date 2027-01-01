import type { CalendarProviderKey } from "@/features/calendar/interfaces/calendar.interfaces";

export const CalendarProviderOptions: { id: CalendarProviderKey; label: string }[] = [
    { id: "GOOGLE", label: "Google Calendar" },
    { id: "MICROSOFT", label: "Microsoft 365 / Outlook" },
];
