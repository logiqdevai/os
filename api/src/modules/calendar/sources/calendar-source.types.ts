import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { RemoteEvent, RemoteEventInput } from '../sync/providers/provider.types';

/**
 * 19 §5 — group of a calendar source:
 *  - events: the calendar's own events (always on).
 *  - reminders: standalone reminders, message reminders, CRM calls and follow-ups (always on: they make the member busy).
 *  - dates: read-only dates owned by other modules that the member may add to their calendar (calendar_sources).
 */
export type CalendarSourceGroup = 'events' | 'reminders' | 'dates';

/** One dated item of a source, shaped for every calendar view. */
export interface CalendarItem {
    /** `${source}:${source_id}` — unique across sources. */
    key: string;
    source: string;
    source_id: string;
    title: string;
    all_day: boolean;
    /** Timed items. */
    starts_at: string | null;
    ends_at: string | null;
    /** All-day items: inclusive dates (YYYY-MM-DD). */
    start_date: string | null;
    end_date: string | null;
    /** Token color name (info, success, warning, danger, violet, neutral). */
    color: string;
    /** Where the item opens (the owning module). */
    link: string;
    done: boolean;
    detail: string | null;
}

/** Busy interval contributed by a source (reminders make the member busy, 19 §6). */
export interface SourceBusy {
    membership_id: string;
    start: Date;
    end: Date;
    title: string;
    source: string;
    source_id: string;
}

/** An app item pushed to a provider calendar by the sync engine. */
export interface SyncItem {
    id: string;
    updated_at: Date;
    input: Omit<RemoteEventInput, 'app_ref'>;
}

/**
 * Sync support of a source (19 §7): which items of a member go to their default target calendar and how a change made
 * in Google / Microsoft comes back. New sources become syncable by adding this block — no schema change.
 */
export interface CalendarSourceSync {
    /** Key stored on CalendarEventSyncMapping.source. */
    mapping_source: string;
    /** CalendarConnection.push_sources keys this source answers to. */
    push_keys: string[];
    /** Items of the member inside [from, to) for the given push keys. */
    items(organizationId: string, membershipId: string, pushKeys: string[], from: Date, to: Date): Promise<SyncItem[]>;
    /** Of `ids`, the ones that still exist and still belong on the member's calendar (others are removed remotely). */
    stillSynced(organizationId: string, membershipId: string, pushKeys: string[], ids: string[]): Promise<Set<string>>;
    /** Of `ids`, the ones that were deleted or cancelled in the app (not completed). */
    deleted(organizationId: string, ids: string[]): Promise<Set<string>>;
    /** A change made on the provider: move the item (time / title). Returns false when the change was not applied. */
    applyRemote(ctx: OrgContext, id: string, remote: RemoteEvent): Promise<boolean>;
}

export interface CalendarSourceDefinition {
    key: string;
    label: string;
    description: string;
    group: CalendarSourceGroup;
    /** Always on the member's calendar; cannot be removed in calendar settings. */
    always_on: boolean;
    /** Whether the caller may see this source at all (its module's read key). */
    available(ctx: OrgContext): boolean;
    /** Items in [from, to) the caller may see. Sources listed through GET /calendar/events (standalone reminders) return []. */
    list(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]>;
    /** Busy intervals of members (reminders group). */
    busy?(organizationId: string, membershipIds: string[], from: Date, to: Date): Promise<SourceBusy[]>;
    sync?: CalendarSourceSync;
}

export const DEFAULT_REMINDER_MINUTES = 15;
export const day = (d: Date) => d.toISOString().slice(0, 10);
export const ITEM_CAP = 500;

export function timedItem(source: string, id: string, v: Omit<CalendarItem, 'key' | 'source' | 'source_id' | 'all_day' | 'start_date' | 'end_date' | 'starts_at' | 'ends_at'> & { starts_at: Date; ends_at: Date }): CalendarItem {
    return { ...v, key: `${source}:${id}`, source, source_id: id, all_day: false, starts_at: v.starts_at.toISOString(), ends_at: v.ends_at.toISOString(), start_date: null, end_date: null };
}

export function dateItem(source: string, id: string, v: Omit<CalendarItem, 'key' | 'source' | 'source_id' | 'all_day' | 'start_date' | 'end_date' | 'starts_at' | 'ends_at'> & { start: Date; end?: Date | null }): CalendarItem {
    const { start, end, ...rest } = v;
    return { ...rest, key: `${source}:${id}`, source, source_id: id, all_day: true, starts_at: null, ends_at: null, start_date: day(start), end_date: day(end ?? start) };
}
