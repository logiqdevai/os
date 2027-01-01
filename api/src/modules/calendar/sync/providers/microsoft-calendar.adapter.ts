import { Injectable } from '@nestjs/common';
import { CalendarProvider } from 'generated/prisma';
import { DateTime } from 'luxon';
import { ComposioClient } from '@/integrations/composio/composio.client';
import { parseRRule } from '../../utils/recurrence.utils';
import { SYNC_FUTURE_DAYS, SYNC_PAST_DAYS } from './provider.types';
import { Cursor } from './interfaces/microsoft-calendar.interface';
import { CalendarProviderAdapter, RemoteCalendar, RemoteChanges, RemoteEvent, RemoteEventInput } from './interfaces/provider.interface';
import { ComposioError } from '@/integrations/composio/composio.errors';

/* eslint-disable @typescript-eslint/no-explicit-any */
type MEvent = Record<string, any>;

const enc = encodeURIComponent;
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PREFER_UTC = { Prefer: 'outlook.timezone="UTC", odata.maxpagesize=200' };
/** A calendarView delta window is renewed (full listing) once its start is this many days old. */
const WINDOW_RENEW_DAYS = 7;

/**
 * Microsoft Graph calendar API (https://learn.microsoft.com/graph/api/resources/calendar) through the Composio proxy.
 * Changes come from calendarView/delta over a rolling window, so series arrive as individual occurrences; series the
 * app pushes are written as Graph recurrences. Times are exchanged in UTC (Prefer: outlook.timezone="UTC").
 */
@Injectable()
export class MicrosoftCalendarAdapter implements CalendarProviderAdapter {
    readonly provider = CalendarProvider.MICROSOFT;
    readonly toolkit = 'outlook' as const;
    // No Composio push trigger is wired for Outlook calendars yet: changes are picked up by the sync poll.
    readonly triggers: string[] = [];

    constructor(private readonly composio: ComposioClient) { }

    async profile(account: string) {
        const me = await this.composio.proxy<MEvent>(account, { method: 'GET', endpoint: '/me', query: { $select: 'id,mail,userPrincipalName' } });
        return { external_account_id: me?.id ?? null, email: (me?.mail ?? me?.userPrincipalName ?? null)?.toLowerCase() ?? null };
    }

    async listCalendars(account: string): Promise<RemoteCalendar[]> {
        const res = await this.composio.proxy<MEvent>(account, { method: 'GET', endpoint: '/me/calendars', query: { $top: 100 } });
        return ((res?.value ?? []) as MEvent[]).map((c) => ({
            external_id: c.id,
            name: c.name ?? 'Calendar',
            color: c.hexColor || null,
            is_primary: !!c.isDefaultCalendar,
            access_role: c.canEdit ? (c.isDefaultCalendar || c.owner?.address ? 'owner' : 'writer') : 'reader',
        }));
    }

    async listChanges(account: string, calendarId: string, cursor: string | null): Promise<RemoteChanges> {
        const parsed = cursor ? (safe(cursor) as Cursor | null) : null;
        const renew = !parsed || DateTime.fromISO(parsed.from) < DateTime.now().minus({ days: SYNC_PAST_DAYS + WINDOW_RENEW_DAYS });
        if (!renew) {
            try {
                return await this.walk(account, parsed.delta, false, { from: new Date(parsed.from), to: new Date(parsed.to) });
            } catch (err) {
                if (!(err instanceof ComposioError && (err.status === 410 || err.status === 400 || err.status === 404))) throw err;
            }
        }
        const from = DateTime.now().minus({ days: SYNC_PAST_DAYS }).startOf('day').toUTC();
        const to = DateTime.now().plus({ days: SYNC_FUTURE_DAYS }).endOf('day').toUTC();
        const first = `/me/calendars/${enc(calendarId)}/calendarView/delta?startDateTime=${enc(from.toISO())}&endDateTime=${enc(to.toISO())}`;
        return this.walk(account, first, true, { from: from.toJSDate(), to: to.toJSDate() });
    }

    private async walk(account: string, start: string, full: boolean, window: { from: Date; to: Date }): Promise<RemoteChanges> {
        const events: RemoteEvent[] = [];
        let link: string | null = start;
        let delta: string | null = null;
        let guard = 0;
        while (link && guard++ < 200) {
            const res = await this.composio.proxy<MEvent>(account, { method: 'GET', endpoint: relative(link), headers: PREFER_UTC });
            for (const e of (res?.value ?? []) as MEvent[]) {
                if (e['@removed']) {
                    events.push({ ...emptyEvent(e.id), cancelled: true });
                    continue;
                }
                const n = this.normalize(e);
                if (n) events.push(n);
            }
            link = res?.['@odata.nextLink'] ?? null;
            delta = res?.['@odata.deltaLink'] ?? delta;
        }
        return { events, cursor: delta ? JSON.stringify({ delta, from: window.from.toISOString(), to: window.to.toISOString() } satisfies Cursor) : null, full, window };
    }

    async listInstances(account: string, _calendarId: string, masterId: string, from: Date, to: Date): Promise<RemoteEvent[]> {
        const res = await this.composio.proxy<MEvent>(account, {
            method: 'GET',
            endpoint: `/me/events/${enc(masterId)}/instances`,
            query: { startDateTime: from.toISOString(), endDateTime: to.toISOString(), $top: 500 },
            headers: PREFER_UTC,
        });
        return ((res?.value ?? []) as MEvent[]).map((e) => this.normalize(e)).filter((e): e is RemoteEvent => !!e && !e.cancelled);
    }

    async create(account: string, calendarId: string, input: RemoteEventInput) {
        const res = await this.composio.proxy<MEvent>(account, { method: 'POST', endpoint: `/me/calendars/${enc(calendarId)}/events`, body: this.body(input), headers: PREFER_UTC });
        const created = this.normalize(res) as RemoteEvent;
        await this.removeExdates(account, created.id, input);
        return created;
    }

    async update(account: string, _calendarId: string, eventId: string, input: RemoteEventInput) {
        const res = await this.composio.proxy<MEvent>(account, { method: 'PATCH', endpoint: `/me/events/${enc(eventId)}`, body: this.body(input), headers: PREFER_UTC });
        await this.removeExdates(account, eventId, input);
        return this.normalize(res) as RemoteEvent;
    }

    async remove(account: string, _calendarId: string, eventId: string) {
        try {
            await this.composio.proxy(account, { method: 'DELETE', endpoint: `/me/events/${enc(eventId)}` });
        } catch (err) {
            if (err instanceof ComposioError && (err.status === 404 || err.status === 410)) return;
            throw err;
        }
    }

    /** Graph recurrences have no EXDATE: cancelled / edited occurrences of a pushed series are deleted as instances. */
    private async removeExdates(account: string, masterId: string, input: RemoteEventInput) {
        if (!input.recurrence_rule || !input.recurrence_exdates.length) return;
        const times = new Set(input.recurrence_exdates.map((d) => d.getTime()));
        const from = new Date(Math.min(...times) - 86_400_000);
        const to = new Date(Math.max(...times) + 86_400_000);
        const instances = await this.listInstances(account, '', masterId, from, to).catch(() => []);
        for (const i of instances) {
            if (times.has(i.starts_at.getTime()) || (i.original_start && times.has(i.original_start.getTime()))) await this.remove(account, '', i.id);
        }
    }

    // ------------------------------------------------------------------ mapping

    private body(i: RemoteEventInput): MEvent {
        const time = (d: Date) => i.all_day
            ? { dateTime: `${DateTime.fromJSDate(d, { zone: i.timezone }).toISODate()}T00:00:00`, timeZone: i.timezone }
            : { dateTime: DateTime.fromJSDate(d).toUTC().toFormat("yyyy-MM-dd'T'HH:mm:ss"), timeZone: 'UTC' };
        const reminder = i.reminders === null ? undefined : i.reminders.length ? { isReminderOn: true, reminderMinutesBeforeStart: Math.min(...i.reminders.map((r) => r.minutes)) } : { isReminderOn: false };
        return {
            subject: i.title,
            body: { contentType: 'text', content: i.description ?? '' },
            location: { displayName: i.location ?? '' },
            start: time(i.starts_at),
            end: time(i.ends_at),
            isAllDay: i.all_day,
            showAs: i.shows_as_busy ? 'busy' : 'free',
            sensitivity: i.private ? 'private' : 'normal',
            recurrence: i.recurrence_rule ? this.recurrence(i) : null,
            ...reminder,
            ...(i.create_conference && { isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' }),
        };
    }

    private recurrence(i: RemoteEventInput) {
        const r = parseRRule(i.recurrence_rule);
        if (!r) return null;
        const start = DateTime.fromJSDate(i.starts_at, { zone: i.timezone });
        const pattern = r.freq === 'DAILY'
            ? { type: 'daily', interval: r.interval }
            : r.freq === 'WEEKLY'
                ? { type: 'weekly', interval: r.interval, daysOfWeek: (r.byday.length ? r.byday : [start.weekday % 7]).map((d) => DAY_NAMES[d]), firstDayOfWeek: 'monday' }
                : { type: 'absoluteMonthly', interval: r.interval, dayOfMonth: start.day };
        const range = r.count
            ? { type: 'numbered', startDate: start.toISODate(), numberOfOccurrences: r.count, recurrenceTimeZone: i.timezone }
            : r.until
                ? { type: 'endDate', startDate: start.toISODate(), endDate: DateTime.fromJSDate(r.until, { zone: i.timezone }).toISODate(), recurrenceTimeZone: i.timezone }
                : { type: 'noEnd', startDate: start.toISODate(), recurrenceTimeZone: i.timezone };
        return { pattern, range };
    }

    private normalize(e: MEvent | null): RemoteEvent | null {
        if (!e?.id) return null;
        const allDay = !!e.isAllDay;
        const zone = e.originalStartTimeZone && e.originalStartTimeZone !== 'tzone://Microsoft/Custom' ? e.originalStartTimeZone : null;
        const parse = (t: MEvent | undefined) => {
            if (!t?.dateTime) return null;
            const raw = String(t.dateTime).replace(/\.\d+$/, '');
            if (allDay) return DateTime.fromISO(raw.slice(0, 10), { zone: isIana(zone) ? zone : 'UTC' }).toJSDate();
            return DateTime.fromISO(raw, { zone: t.timeZone && isIana(t.timeZone) ? t.timeZone : 'UTC' }).toJSDate();
        };
        const starts = parse(e.start) ?? new Date(0);
        const responses: Record<string, RemoteEvent['attendees'][number]['response']> = { accepted: 'ACCEPTED', declined: 'DECLINED', tentativelyAccepted: 'TENTATIVE' };
        return {
            id: e.id,
            ical_uid: e.iCalUId ?? null,
            etag: e['@odata.etag'] ?? e.changeKey ?? null,
            updated_at: e.lastModifiedDateTime ? new Date(e.lastModifiedDateTime) : null,
            cancelled: !!e.isCancelled,
            title: e.subject ?? '(No title)',
            description: e.body?.contentType === 'text' ? e.body?.content ?? null : e.bodyPreview ?? null,
            location: e.location?.displayName || null,
            starts_at: starts,
            ends_at: parse(e.end) ?? starts,
            all_day: allDay,
            timezone: isIana(zone) ? zone : null,
            // Series arrive from calendarView as occurrences; the master's rule is not needed by the app.
            recurrence_rule: null,
            recurrence_exdates: [],
            recurring_master_id: e.type === 'occurrence' || e.type === 'exception' ? e.seriesMasterId ?? null : null,
            original_start: e.originalStart ? new Date(e.originalStart) : null,
            reminders: e.isReminderOn === false ? [] : typeof e.reminderMinutesBeforeStart === 'number' ? [{ method: 'popup', minutes: e.reminderMinutesBeforeStart }] : null,
            meeting_url: e.onlineMeeting?.joinUrl ?? e.onlineMeetingUrl ?? null,
            meeting_external_id: null,
            conference: e.isOnlineMeeting && e.onlineMeetingProvider === 'teamsForBusiness' ? 'MICROSOFT_TEAMS' : null,
            organizer_email: e.organizer?.emailAddress?.address?.toLowerCase() ?? null,
            organizer_self: e.isOrganizer !== false,
            attendees: ((e.attendees ?? []) as MEvent[]).filter((a) => a.emailAddress?.address && a.type !== 'resource').map((a) => ({
                email: String(a.emailAddress.address).toLowerCase(),
                name: a.emailAddress.name ?? null,
                response: responses[a.status?.response] ?? 'NEEDS_ACTION',
            })),
            private: e.sensitivity === 'private' || e.sensitivity === 'confidential',
            shows_as_busy: e.showAs !== 'free',
            app_ref: null,
        };
    }
}

function relative(link: string) {
    return link.replace(/^https:\/\/graph\.microsoft\.com\/v1\.0/i, '');
}

function isIana(zone: string | null | undefined): zone is string {
    return !!zone && DateTime.now().setZone(zone).isValid;
}

function safe(text: string) {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function emptyEvent(id: string): RemoteEvent {
    return {
        id, ical_uid: null, etag: null, updated_at: null, cancelled: false, title: '', description: null, location: null, starts_at: new Date(0), ends_at: new Date(0), all_day: false,
        timezone: null, recurrence_rule: null, recurrence_exdates: [], recurring_master_id: null, original_start: null, reminders: null, meeting_url: null, meeting_external_id: null, conference: null,
        organizer_email: null, organizer_self: true, attendees: [], private: false, shows_as_busy: true, app_ref: null,
    };
}
