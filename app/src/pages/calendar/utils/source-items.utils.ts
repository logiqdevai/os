import { addDays, parseISO } from "date-fns";
import type { CalendarEventItem, CalendarItem, CalendarSource } from "@/features/calendar/interfaces/calendar.interfaces";

/**
 * Calendar-source items (message reminders, CRM calls and follow-ups, milestones, due dates, leave …) are read-only on the
 * grid. They are mapped to the event-item shape so every view renders them; `source_item` marks them and carries the link
 * into the owning module. Timed items (reminders) keep their time; dates become all-day chips.
 */
export function sourceItemsToEvents(items: CalendarItem[], sources: CalendarSource[]): CalendarEventItem[] {
    const byKey = new Map(sources.map((s) => [s.key, s]));
    return items.map((p) => {
        const src = byKey.get(p.source);
        const timed = !p.all_day && !!p.starts_at;
        const starts = timed ? (p.starts_at as string) : parseISO(p.start_date as string).toISOString();
        const ends = timed ? (p.ends_at ?? p.starts_at) as string : addDays(parseISO((p.end_date ?? p.start_date) as string), 1).toISOString();
        return {
            id: p.key,
            key: `item:${p.key}`,
            occurrence_start: null,
            starts_at: starts,
            ends_at: ends,
            all_day: !timed,
            status: "CONFIRMED",
            masked: false,
            title: p.done ? `✓ ${p.title}` : p.title,
            location: null,
            meeting_url: null,
            visibility: "PRIVATE",
            shows_as_busy: src?.group === "reminders",
            color: p.color,
            recurring: false,
            calendar: { id: `source:${p.source}`, name: `${src?.label ?? p.source}${p.detail ? ` · ${p.detail}` : ""}`, color: p.color, kind: "PROJECT" },
            event_type: null,
            organizer: null,
            my_response: null,
            is_organizer: false,
            attendee_count: 0,
            project_id: null,
            can_edit: false,
            source_item: { source: p.source, group: src?.group ?? "dates", link: p.link },
        };
    });
}

/** Standalone reminders are events of the system type `reminder`: the filter shows / hides them with the reminders group. */
export const isStandaloneReminder = (e: CalendarEventItem) => e.event_type?.slug === "reminder";
