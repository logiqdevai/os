import { CalendarProvider } from 'generated/prisma';

/** A calendar found on the provider account. */
export interface RemoteCalendar {
    external_id: string;
    name: string;
    color: string | null;
    is_primary: boolean;
    /** owner | writer | reader | freeBusyReader */
    access_role: string;
}

export interface RemoteReminder {
    method: 'popup' | 'email';
    minutes: number;
}

/** What the app sends to the provider for one item (19 §7). */
export interface RemoteEventInput {
    title: string;
    description: string | null;
    location: string | null;
    starts_at: Date;
    ends_at: Date;
    all_day: boolean;
    /** IANA zone the item was scheduled in (all-day boundaries, recurrence). */
    timezone: string;
    /** Local RRULE subset (FREQ=DAILY|WEEKLY|MONTHLY …), series masters only. */
    recurrence_rule: string | null;
    recurrence_exdates: Date[];
    /** null = leave the provider default; [] = no reminders. */
    reminders: RemoteReminder[] | null;
    meeting_url: string | null;
    /** Ask the provider to create a video meeting (Google Meet / Teams) when the remote event has none yet. */
    create_conference: boolean;
    private: boolean;
    shows_as_busy: boolean;
    /** App reference stored on the remote event (Google private extended properties) to re-link lost mappings. */
    app_ref: { source: string; source_id: string };
}

/** A provider event normalized for the sync engine. */
export interface RemoteEvent {
    id: string;
    ical_uid: string | null;
    etag: string | null;
    updated_at: Date | null;
    cancelled: boolean;
    title: string;
    description: string | null;
    location: string | null;
    starts_at: Date;
    ends_at: Date;
    all_day: boolean;
    timezone: string | null;
    /** RRULE body (without the "RRULE:" prefix) of a series master. */
    recurrence_rule: string | null;
    /** EXDATEs of a series master. */
    recurrence_exdates: Date[];
    /** Instance of a series: the master's provider id and the instance's original start. */
    recurring_master_id: string | null;
    original_start: Date | null;
    /** null = provider default reminders. */
    reminders: RemoteReminder[] | null;
    meeting_url: string | null;
    meeting_external_id: string | null;
    conference: 'GOOGLE_MEET' | 'MICROSOFT_TEAMS' | 'ZOOM' | null;
    organizer_email: string | null;
    organizer_self: boolean;
    attendees: { email: string; name: string | null; response: 'ACCEPTED' | 'DECLINED' | 'TENTATIVE' | 'NEEDS_ACTION' }[];
    private: boolean;
    shows_as_busy: boolean;
    app_ref: { source: string; source_id: string } | null;
}

export interface RemoteChanges {
    events: RemoteEvent[];
    /** Cursor for the next incremental call. */
    cursor: string | null;
    /** The old cursor was rejected: the result is a full listing and unseen mapped events were deleted remotely. */
    full: boolean;
    /** Providers that list a time window (Microsoft calendarView): a full listing only speaks for items inside it. */
    window?: { from: Date; to: Date };
}

/** One provider behind Composio: the calendar REST API of the connected account. */
export interface CalendarProviderAdapter {
    readonly provider: CalendarProvider;
    readonly toolkit: 'googlecalendar' | 'outlook';
    /** Trigger slugs that push changes to the webhook (best effort; sync also polls). */
    readonly triggers: string[];
    profile(account: string): Promise<{ external_account_id: string | null; email: string | null }>;
    listCalendars(account: string): Promise<RemoteCalendar[]>;
    listChanges(account: string, calendarId: string, cursor: string | null): Promise<RemoteChanges>;
    /** Instances of a series the app cannot store as a rule (outside the local RRULE subset), within [from, to). */
    listInstances(account: string, calendarId: string, masterId: string, from: Date, to: Date): Promise<RemoteEvent[]>;
    create(account: string, calendarId: string, input: RemoteEventInput): Promise<RemoteEvent>;
    update(account: string, calendarId: string, eventId: string, input: RemoteEventInput): Promise<RemoteEvent>;
    remove(account: string, calendarId: string, eventId: string): Promise<void>;
}

/** Sync window: past items are not pushed, far-future ones not pulled. */
export const SYNC_PAST_DAYS = 30;
export const SYNC_FUTURE_DAYS = 365;
