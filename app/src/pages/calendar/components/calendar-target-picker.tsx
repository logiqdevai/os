import { useMemo, useState } from "react";
import { EntityPicker, type PickerItem } from "@/components/ui/entity-picker";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePermissions } from "@/hooks/use-permission";
import { useCalendarPeople } from "@/features/calendar/hooks/use-calendar";
import type { CalendarRow } from "@/features/calendar/interfaces/calendar.interfaces";
import { CalendarKindFormOptions } from "@/config/constants/dropdowns/calendar/calendar.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { useSessionData } from "@/features/session/hooks/use-session";
import { memberPickerItem } from "@/components/ui/member-avatar";

/** Value prefix for "this member's personal calendar" when it is not in the caller's calendar list (sent as for_membership_id). */
const MEMBER_PREFIX = "member:";

/** Splits a picker value into the event DTO's target: a calendar id, or a member whose personal calendar should be used. */
export function calendarTarget(value: string): { calendar_id?: string; for_membership_id?: string } {
    return value.startsWith(MEMBER_PREFIX) ? { for_membership_id: value.slice(MEMBER_PREFIX.length) } : { calendar_id: value };
}

interface CalendarTargetPickerProps {
    /** Calendars the caller can write to (role WRITE or MANAGE). */
    calendars: CalendarRow[];
    value: string;
    onChange: (value: string) => void;
    /** Offer members' calendars that are not in the list yet (create only; needs calendar.events.manage). */
    allowMembers?: boolean;
}

/**
 * Where an event goes: your calendars, team / organization calendars, and other members' calendars you may write to
 * (shared with you with WRITE, or any member's with calendar.events.manage — searched on the server).
 * @perm calendar.events.create · members' calendars: WRITE share or calendar.events.manage
 * @api GET /calendar/calendars · GET /calendar/people (member search) · POST /calendar/events { calendar_id | for_membership_id }
 */
export function CalendarTargetPicker({ calendars, value, onChange, allowMembers }: CalendarTargetPickerProps) {
    const p = usePermissions();
    const me = useSessionData()?.active_organization?.membership_id;
    const canAnyMember = !!allowMembers && p.can("calendar.events.manage");
    const [search, setSearch] = useState("");
    const debounced = useDebouncedValue(search);
    const people = useCalendarPeople(debounced, canAnyMember);
    const [picked, setPicked] = useState<PickerItem | null>(null);

    const items = useMemo(() => {
        const q = search.trim().toLowerCase();
        const own: PickerItem[] = calendars.map((c) => {
            const others = c.kind === "PERSONAL" && !!c.owner && c.owner.id !== me;
            return { id: c.id, label: others ? c.owner!.name : c.name, hint: others ? "Member's calendar" : getDropdownOptionLabel(CalendarKindFormOptions, c.kind) };
        });
        const withCalendar = new Set(calendars.filter((c) => c.kind === "PERSONAL").map((c) => c.owner?.id));
        const members: PickerItem[] = canAnyMember
            ? (people.data ?? []).filter((m) => !m.is_me && !withCalendar.has(m.id)).map((m) => memberPickerItem(`${MEMBER_PREFIX}${m.id}`, { display_name: m.name, email: m.email, profile_photo_url: m.photo_url }, "Member's calendar"))
            : [];
        const list = [...own.filter((i) => !q || i.label.toLowerCase().includes(q)), ...members];
        if (picked && picked.id === value && !list.some((i) => i.id === picked.id)) list.push(picked);
        return list;
    }, [calendars, canAnyMember, people.data, search, picked, value, me]);

    return (
        <EntityPicker
            items={items}
            value={value}
            onChange={(id) => {
                if (!id) return;
                setPicked(items.find((i) => i.id === id) ?? null);
                onChange(id);
            }}
            onSearch={setSearch}
            loading={canAnyMember && people.isFetching}
            placeholder="Choose a calendar"
            searchPlaceholder={canAnyMember ? "Search calendars or members…" : "Search calendars…"}
            emptyText="No calendar found"
            ariaLabel="Calendar"
            className="h-9"
        />
    );
}
