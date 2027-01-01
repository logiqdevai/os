import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { CalendarProvider } from 'generated/prisma';
import { DateTime } from 'luxon';
import { ComposioClient } from '@/integrations/composio/composio.client';
import { CalendarProviderAdapter, RemoteCalendar, RemoteChanges, RemoteEvent, RemoteEventInput, RemoteReminder } from './interfaces/provider.interface';
import { ComposioError } from '@/integrations/composio/composio.errors';

/* eslint-disable @typescript-eslint/no-explicit-any */
type GEvent = Record<string, any>;

const enc = encodeURIComponent;
const utcStamp = (d: Date) => DateTime.fromJSDate(d).toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");

/**
 * Google Calendar API v3 (https://developers.google.com/calendar/api/v3/reference) through the Composio proxy. Events are
 * written with sendUpdates=none (the app sends its own invitations) and without attendees (members sync their own
 * calendars), with the app reference in private extended properties. Incremental sync uses nextSyncToken; 410 = full.
 */
@Injectable()
export class GoogleCalendarAdapter implements CalendarProviderAdapter {
    readonly provider = CalendarProvider.GOOGLE;
    readonly toolkit = 'googlecalendar' as const;
    readonly triggers = ['GOOGLECALENDAR_GOOGLE_CALENDAR_EVENT_SYNC_TRIGGER'];

    constructor(private readonly composio: ComposioClient) { }

    async profile(account: string) {
        const primary = await this.composio.proxy<GEvent>(account, { method: 'GET', endpoint: '/users/me/calendarList/primary' });
        return { external_account_id: primary?.id ?? null, email: primary?.id ?? null };
    }

    async listCalendars(account: string): Promise<RemoteCalendar[]> {
        const out: RemoteCalendar[] = [];
        let pageToken: string | undefined;
        do {
            const res = await this.composio.proxy<GEvent>(account, { method: 'GET', endpoint: '/users/me/calendarList', query: { maxResults: 250, pageToken } });
            for (const c of res?.items ?? []) {
                if (c.deleted) continue;
                out.push({ external_id: c.id, name: c.summaryOverride ?? c.summary ?? c.id, color: c.backgroundColor ?? null, is_primary: !!c.primary, access_role: c.accessRole ?? 'reader' });
            }
            pageToken = res?.nextPageToken;
        } while (pageToken);
        return out;
    }

    async listChanges(account: string, calendarId: string, cursor: string | null): Promise<RemoteChanges> {
        try {
            return await this.page(account, calendarId, cursor, !cursor);
        } catch (err) {
            // 410 Gone: the sync token expired — list everything again.
            if (cursor && err instanceof ComposioError && err.status === 410) return this.page(account, calendarId, null, true);
            throw err;
        }
    }

    private async page(account: string, calendarId: string, syncToken: string | null, full: boolean): Promise<RemoteChanges> {
        const events: RemoteEvent[] = [];
        let pageToken: string | undefined;
        let next: string | null = null;
        do {
            const res = await this.composio.proxy<GEvent>(account, {
                method: 'GET',
                endpoint: `/calendars/${enc(calendarId)}/events`,
                // showDeleted: cancelled occurrences of a series arrive as cancelled exceptions (they become EXDATEs locally).
                query: { maxResults: 2500, pageToken, syncToken: syncToken ?? undefined, singleEvents: false, showDeleted: true },
            });
            for (const e of res?.items ?? []) {
                const n = this.normalize(e);
                if (n) events.push(n);
            }
            pageToken = res?.nextPageToken;
            next = res?.nextSyncToken ?? next;
        } while (pageToken);
        return { events, cursor: next, full };
    }

    async listInstances(account: string, calendarId: string, masterId: string, from: Date, to: Date): Promise<RemoteEvent[]> {
        const out: RemoteEvent[] = [];
        let pageToken: string | undefined;
        do {
            const res = await this.composio.proxy<GEvent>(account, {
                method: 'GET',
                endpoint: `/calendars/${enc(calendarId)}/events/${enc(masterId)}/instances`,
                query: { timeMin: from.toISOString(), timeMax: to.toISOString(), maxResults: 2500, pageToken },
            });
            for (const e of res?.items ?? []) {
                const n = this.normalize(e);
                if (n && !n.cancelled) out.push(n);
            }
            pageToken = res?.nextPageToken;
        } while (pageToken);
        return out;
    }

    async create(account: string, calendarId: string, input: RemoteEventInput) {
        const res = await this.composio.proxy<GEvent>(account, {
            method: 'POST',
            endpoint: `/calendars/${enc(calendarId)}/events`,
            query: { sendUpdates: 'none', conferenceDataVersion: 1 },
            body: this.body(input, true),
        });
        return this.normalize(res) as RemoteEvent;
    }

    async update(account: string, calendarId: string, eventId: string, input: RemoteEventInput) {
        const res = await this.composio.proxy<GEvent>(account, {
            method: 'PATCH',
            endpoint: `/calendars/${enc(calendarId)}/events/${enc(eventId)}`,
            query: { sendUpdates: 'none', conferenceDataVersion: 1 },
            body: this.body(input, false),
        });
        return this.normalize(res) as RemoteEvent;
    }

    async remove(account: string, calendarId: string, eventId: string) {
        try {
            await this.composio.proxy(account, { method: 'DELETE', endpoint: `/calendars/${enc(calendarId)}/events/${enc(eventId)}`, query: { sendUpdates: 'none' } });
        } catch (err) {
            if (err instanceof ComposioError && (err.status === 404 || err.status === 410)) return;
            throw err;
        }
    }

    // ------------------------------------------------------------------ mapping

    private body(i: RemoteEventInput, creating: boolean): GEvent {
        const time = (d: Date) => i.all_day
            ? { date: DateTime.fromJSDate(d, { zone: i.timezone }).toISODate(), dateTime: null, timeZone: null }
            : { dateTime: d.toISOString(), timeZone: i.timezone, date: null };
        const recurrence = i.recurrence_rule
            ? [`RRULE:${i.recurrence_rule.replace(/^RRULE:/i, '')}`, ...i.recurrence_exdates.map((d) => i.all_day ? `EXDATE;VALUE=DATE:${DateTime.fromJSDate(d, { zone: i.timezone }).toFormat('yyyyMMdd')}` : `EXDATE:${utcStamp(d)}`)]
            : [];
        return {
            summary: i.title,
            description: i.description ?? '',
            location: i.location ?? '',
            start: time(i.starts_at),
            end: time(i.ends_at),
            ...(creating ? (recurrence.length ? { recurrence } : {}) : { recurrence }),
            ...(i.reminders && { reminders: { useDefault: false, overrides: i.reminders.slice(0, 5).map((r) => ({ method: r.method, minutes: Math.min(r.minutes, 40320) })) } }),
            transparency: i.shows_as_busy ? 'opaque' : 'transparent',
            visibility: i.private ? 'private' : 'default',
            extendedProperties: { private: { logiqdev_source: i.app_ref.source, logiqdev_id: i.app_ref.source_id } },
            ...(i.create_conference && { conferenceData: { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } } }),
            ...(!i.create_conference && i.meeting_url && creating && { source: { title: 'Meeting link', url: i.meeting_url } }),
        };
    }

    private normalize(e: GEvent | null): RemoteEvent | null {
        if (!e?.id) return null;
        const cancelled = e.status === 'cancelled';
        const allDay = !!e.start?.date;
        const zone = e.start?.timeZone ?? undefined;
        const parse = (t: GEvent | undefined) => !t ? null : t.dateTime ? new Date(t.dateTime) : t.date ? DateTime.fromISO(t.date, { zone: zone ?? 'UTC' }).toJSDate() : null;
        const starts = parse(e.start);
        const ends = parse(e.end);
        const rrule = (e.recurrence as string[] | undefined)?.find((r) => /^RRULE:/i.test(r))?.replace(/^RRULE:/i, '') ?? null;
        const video = (e.conferenceData?.entryPoints as GEvent[] | undefined)?.find((p) => p.entryPointType === 'video');
        const solution = e.conferenceData?.conferenceSolution?.key?.type as string | undefined;
        const reminders: RemoteReminder[] | null = e.reminders?.useDefault === false ? ((e.reminders.overrides ?? []) as GEvent[]).map((o) => ({ method: o.method === 'email' ? 'email' : 'popup', minutes: Number(o.minutes) || 0 })) : null;
        const priv = e.extendedProperties?.private ?? {};
        return {
            id: e.id,
            ical_uid: e.iCalUID ?? null,
            etag: e.etag ?? null,
            updated_at: e.updated ? new Date(e.updated) : null,
            cancelled,
            title: e.summary ?? '(No title)',
            description: e.description ?? null,
            location: e.location ?? null,
            starts_at: starts ?? new Date(0),
            ends_at: ends ?? starts ?? new Date(0),
            all_day: allDay,
            timezone: zone ?? null,
            recurrence_rule: rrule,
            recurrence_exdates: ((e.recurrence ?? []) as string[]).filter((r) => /^EXDATE/i.test(r)).flatMap((r) => parseExdates(r, zone)),
            recurring_master_id: e.recurringEventId ?? null,
            original_start: parse(e.originalStartTime),
            reminders,
            meeting_url: e.hangoutLink ?? video?.uri ?? null,
            meeting_external_id: e.conferenceData?.conferenceId ?? null,
            conference: solution === 'hangoutsMeet' ? 'GOOGLE_MEET' : video?.uri?.includes('zoom.us') ? 'ZOOM' : null,
            organizer_email: e.organizer?.email ?? null,
            organizer_self: e.organizer?.self !== false,
            attendees: ((e.attendees ?? []) as GEvent[]).filter((a) => !a.resource && a.email).map((a) => ({
                email: String(a.email).toLowerCase(),
                name: a.displayName ?? null,
                response: a.responseStatus === 'accepted' ? 'ACCEPTED' : a.responseStatus === 'declined' ? 'DECLINED' : a.responseStatus === 'tentative' ? 'TENTATIVE' : 'NEEDS_ACTION',
            })),
            private: e.visibility === 'private' || e.visibility === 'confidential',
            shows_as_busy: e.transparency !== 'transparent',
            app_ref: priv.logiqdev_source && priv.logiqdev_id ? { source: priv.logiqdev_source, source_id: priv.logiqdev_id } : null,
        };
    }
}

/** `EXDATE;TZID=Europe/Athens:20270105T100000,20270112T100000` / `EXDATE:20270105T080000Z` / `EXDATE;VALUE=DATE:20270105`. */
function parseExdates(line: string, fallbackZone: string | undefined): Date[] {
    const [head, values = ''] = line.split(':');
    const tz = /TZID=([^;:]+)/i.exec(head)?.[1] ?? fallbackZone ?? 'UTC';
    return values.split(',').map((v) => v.trim()).filter(Boolean).map((v) => {
        const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(v);
        if (!m) return null;
        const [, y, mo, d, h = '00', mi = '00', sec = '00', z] = m;
        return DateTime.fromISO(`${y}-${mo}-${d}T${h}:${mi}:${sec}`, { zone: z ? 'UTC' : tz }).toJSDate();
    }).filter((d): d is Date => !!d && !Number.isNaN(d.getTime()));
}
