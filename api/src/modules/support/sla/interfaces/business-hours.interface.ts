/**
 * Business-hours arithmetic for SLA targets (13 §2, §7). Organization.business_hours (01 §14) may be either
 * `{ start: "09:00", end: "17:00" }` (with Organization.working_days = ISO weekdays [1..7]) or per weekday
 * `{ mon: { start, end } | null, tue: … }`. Anything unparseable falls back to Mon–Fri 09:00–17:00.
 */
export interface BusinessHours {
    timezone: string;
    /** ISO weekday (1 = Monday … 7 = Sunday) → [startMinute, endMinute) local time. */
    days: Map<number, [number, number]>;
}
