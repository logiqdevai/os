import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
    CalendarAttendeeKind, CalendarAttendeeResponse, CalendarConnectionStatus, CalendarEventStatus, CalendarEventVisibility, CalendarKind, CalendarProvider, CalendarReminderMethod, CalendarSyncDirection,
    CalendarSyncMappingStatus, CalendarSyncRunStatus, ConferencingProvider, ModuleKey, Prisma,
} from 'generated/prisma';
import { DateTime } from 'luxon';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { EventsService, PublishedEvent } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ComposioClient, ComposioError } from '@/integrations/composio/composio.client';
import { CalendarAccessService } from '../calendar-access.service';
import { CalendarEventsService } from '../calendar-events.service';
import { CalendarSourcesService } from '../sources/calendar-sources.service';
import { parseRRule, seriesEndsAt } from '../utils/recurrence.utils';
import { isValidZone } from '../utils/availability.utils';
import { GoogleCalendarAdapter } from './providers/google-calendar.adapter';
import { MicrosoftCalendarAdapter } from './providers/microsoft-calendar.adapter';
import { CalendarProviderAdapter, RemoteEvent, RemoteEventInput, RemoteReminder, SYNC_FUTURE_DAYS, SYNC_PAST_DAYS } from './providers/provider.types';

const EVENT = 'calendar_event';
const POLL_EVERY_MS = 5 * 60_000;
const DISCOVER_EVERY_MS = 60 * 60_000;
const PUSH_DEBOUNCE_MS = 4_000;
const MAX_PARALLEL = 3;
const STALE_RUN_MS = 15 * 60_000;

type Connection = Prisma.CalendarConnectionGetPayload<{ include: { calendars: true } }>;
type ConnCalendar = Connection['calendars'][number];
type Mapping = Prisma.CalendarEventSyncMappingGetPayload<object>;
type LocalEvent = Prisma.CalendarEventGetPayload<{ include: { reminders: true; attendees: { select: { membership_id: true; response: true } } } }>;
interface Desired { source: string; id: string; updated_at: Date; input: Omit<RemoteEventInput, 'app_ref'>; event?: LocalEvent }
interface Counters { pulled: number; pushed: number; deleted: number; conflicts: number; errors: string[] }

/** Provider reminder ↔ app reminder method (19 §9). */
const toRemoteMethod = (m: CalendarReminderMethod): RemoteReminder['method'] => (m === CalendarReminderMethod.EMAIL ? 'email' : 'popup');
const toLocalMethod = (m: RemoteReminder['method']) => (m === 'email' ? CalendarReminderMethod.EMAIL : CalendarReminderMethod.NOTIFICATION);

/**
 * 19 §7 — two-way sync between app calendars and Google Calendar / Microsoft 365 connections (through Composio).
 *  - Pull: provider changes (incremental cursor) create / update / cancel local events of the linked calendar; changes to
 *    pushed reminders, calls and follow-ups move those items in their own module.
 *  - Push: events of the linked calendar, and on the member's default target calendar also the events they organize or
 *    attend elsewhere plus every syncable calendar source (message reminders, CRM calls, follow-ups …).
 *  - Conflicts: when both sides changed since the last sync the newer timestamp wins; the losing side is kept in the
 *    mapping and audited as `calendar.sync_overwritten`.
 * Runs on app changes (event bus, debounced, push only), on Composio webhooks, every 5 minutes, and on demand.
 */
@Injectable()
export class CalendarSyncService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(CalendarSyncService.name);
    private readonly adapters: Record<CalendarProvider, CalendarProviderAdapter>;
    private readonly running = new Set<string>();
    private readonly queued = new Map<string, { timer: NodeJS.Timeout; pull: boolean }>();
    private readonly discovered = new Map<string, number>();
    private polling = false;
    private readonly listener = (e: PublishedEvent) => this.onAppEvent(e).catch((err) => this.logger.warn(`sync enqueue: ${(err as Error).message}`));

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authz: AuthorizationService,
        private readonly access: CalendarAccessService,
        private readonly calendarEvents: CalendarEventsService,
        private readonly sources: CalendarSourcesService,
        private readonly composio: ComposioClient,
        google: GoogleCalendarAdapter,
        microsoft: MicrosoftCalendarAdapter,
    ) {
        this.adapters = { [CalendarProvider.GOOGLE]: google, [CalendarProvider.MICROSOFT]: microsoft };
    }

    adapter(provider: CalendarProvider) {
        return this.adapters[provider];
    }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
        for (const q of this.queued.values()) clearTimeout(q.timer);
    }

    // ------------------------------------------------------------------ scheduling

    /** Debounced sync of one connection; `pull` also reads provider changes (webhooks, polls, manual). */
    enqueue(connectionId: string, opts: { pull?: boolean; delay?: number } = {}) {
        const prev = this.queued.get(connectionId);
        if (prev) clearTimeout(prev.timer);
        const pull = !!opts.pull || !!prev?.pull;
        const timer = setTimeout(() => {
            this.queued.delete(connectionId);
            this.syncConnection(connectionId, { pull, trigger: pull ? 'webhook' : 'incremental' }).catch((err) => this.logger.warn(`sync ${connectionId}: ${(err as Error).message}`));
        }, opts.delay ?? PUSH_DEBOUNCE_MS);
        this.queued.set(connectionId, { timer, pull });
    }

    /** App changes that affect what members have on their provider calendars: push those connections. */
    private async onAppEvent(e: PublishedEvent) {
        const key = e.event_key;
        let members: string[] = [];
        let calendarIds: string[] = [];
        if (key.startsWith('calendar.event_') || key === 'calendar.attendee_responded') {
            if (!e.entity_id) return;
            const ev = await this.prisma.calendarEvent.findUnique({ where: { id: e.entity_id }, select: { calendar_id: true, organizer_membership_id: true, recurring_event_id: true, attendees: { select: { membership_id: true } }, calendar: { select: { owner_membership_id: true } } } });
            // Deleted events: every connection of the organization re-checks its mappings.
            if (!ev) return this.enqueueOrganization(e.organization_id);
            calendarIds = [ev.calendar_id];
            members = [ev.organizer_membership_id, ev.calendar.owner_membership_id, ...ev.attendees.map((a) => a.membership_id)].filter((m): m is string => !!m);
        } else if (key.startsWith('crm.activity.')) {
            const owner = (e.payload?.owner_membership_id as string | undefined) ?? null;
            if (owner) members = [owner];
            else if (key === 'crm.activity.deleted') return this.enqueueOrganization(e.organization_id);
        } else if (key.startsWith('messaging.reminder.')) {
            const m = e.payload?.membership_id as string | undefined;
            if (m) members = [m];
        } else return;
        if (!members.length && !calendarIds.length) return;
        const conns = await this.prisma.calendarConnection.findMany({
            where: { organization_id: e.organization_id, status: CalendarConnectionStatus.ACTIVE, sync_enabled: true, OR: [{ membership_id: { in: members } }, { calendars: { some: { calendar_id: { in: calendarIds }, sync_enabled: true } } }] },
            select: { id: true },
        });
        conns.forEach((c) => this.enqueue(c.id));
    }

    private async enqueueOrganization(organizationId: string) {
        const conns = await this.prisma.calendarConnection.findMany({ where: { organization_id: organizationId, status: CalendarConnectionStatus.ACTIVE, sync_enabled: true }, select: { id: true } });
        conns.forEach((c) => this.enqueue(c.id));
    }

    /** Fallback poll (webhooks are best effort): connections not synced for 5 minutes, a few at a time. */
    @Interval('calendar-sync-poll', 60_000)
    async poll() {
        if (this.polling || !process.env.COMPOSIO_API_KEY) return;
        this.polling = true;
        try {
            const due = await this.prisma.calendarConnection.findMany({
                where: { status: CalendarConnectionStatus.ACTIVE, sync_enabled: true, OR: [{ last_synced_at: null }, { last_synced_at: { lt: new Date(Date.now() - POLL_EVERY_MS) } }] },
                orderBy: { last_synced_at: { sort: 'asc', nulls: 'first' } },
                select: { id: true },
                take: 20,
            });
            for (let i = 0; i < due.length; i += MAX_PARALLEL) {
                await Promise.all(due.slice(i, i + MAX_PARALLEL).map((c) => this.syncConnection(c.id, { pull: true, trigger: 'incremental' }).catch((err) => this.logger.warn(`poll ${c.id}: ${(err as Error).message}`))));
            }
        } finally {
            this.polling = false;
        }
    }

    // ------------------------------------------------------------------ one connection

    async syncConnection(connectionId: string, opts: { pull: boolean; trigger: 'full' | 'incremental' | 'webhook'; discover?: boolean }) {
        if (this.running.has(connectionId)) {
            this.enqueue(connectionId, { pull: opts.pull, delay: 10_000 });
            return null;
        }
        this.running.add(connectionId);
        try {
            const conn = await this.prisma.calendarConnection.findUnique({ where: { id: connectionId }, include: { calendars: true } });
            if (!conn || conn.status !== CalendarConnectionStatus.ACTIVE || !conn.sync_enabled || !conn.composio_account_id) return null;
            const busy = await this.prisma.calendarSyncRun.findFirst({ where: { connection_id: conn.id, status: CalendarSyncRunStatus.RUNNING, started_at: { gt: new Date(Date.now() - STALE_RUN_MS) } } });
            if (busy) return null;
            const run = await this.prisma.calendarSyncRun.create({ data: { connection_id: conn.id, trigger: opts.trigger } });
            const counters: Counters = { pulled: 0, pushed: 0, deleted: 0, conflicts: 0, errors: [] };
            const details: Record<string, unknown> = {};
            try {
                if (this.adapter(conn.provider).triggers.length && !conn.composio_trigger_ids.length) await this.ensureTriggers(conn.id);
                if (opts.discover || opts.trigger === 'full' || Date.now() - (this.discovered.get(conn.id) ?? 0) > DISCOVER_EVERY_MS) await this.discover(conn);
                const fresh = await this.prisma.calendarConnection.findUniqueOrThrow({ where: { id: conn.id }, include: { calendars: true } });
                const ctx = await this.ownerContext(fresh);
                for (const cc of fresh.calendars.filter((c) => c.sync_enabled && c.calendar_id)) {
                    const before = { ...counters, errors: counters.errors.length };
                    try {
                        if (opts.pull && cc.direction !== CalendarSyncDirection.PUSH_ONLY) await this.pull(fresh, cc, ctx, counters);
                        if (cc.direction !== CalendarSyncDirection.PULL_ONLY) await this.push(fresh, cc, ctx, counters);
                        await this.prisma.calendarConnectionCalendar.update({ where: { id: cc.id }, data: { last_synced_at: new Date(), last_error: null } });
                    } catch (err) {
                        if (this.isAuthError(err)) throw err;
                        const message = (err as Error).message.slice(0, 500);
                        counters.errors.push(`${cc.name}: ${message}`);
                        await this.prisma.calendarConnectionCalendar.update({ where: { id: cc.id }, data: { last_error: message } });
                    }
                    details[cc.id] = { name: cc.name, pulled: counters.pulled - before.pulled, pushed: counters.pushed - before.pushed, deleted: counters.deleted - before.deleted };
                }
                await this.prisma.calendarConnection.update({ where: { id: conn.id }, data: { last_synced_at: new Date(), ...(counters.errors.length ? { last_error: counters.errors[0], last_error_at: new Date() } : { last_error: null }) } });
                return await this.prisma.calendarSyncRun.update({
                    where: { id: run.id },
                    data: { status: counters.errors.length ? CalendarSyncRunStatus.PARTIAL : CalendarSyncRunStatus.SUCCEEDED, finished_at: new Date(), events_pulled: counters.pulled, events_pushed: counters.pushed, events_deleted: counters.deleted, conflicts: counters.conflicts, error: counters.errors.join('\n').slice(0, 2000) || null, details: details as Prisma.InputJsonValue },
                });
            } catch (err) {
                const message = (err as Error).message.slice(0, 1000);
                const auth = this.isAuthError(err);
                await this.prisma.calendarConnection.update({ where: { id: conn.id }, data: { last_error: auth ? 'The provider refused access. Reconnect the account.' : message, last_error_at: new Date(), ...(auth && { status: CalendarConnectionStatus.ERROR }) } });
                return await this.prisma.calendarSyncRun.update({ where: { id: run.id }, data: { status: CalendarSyncRunStatus.FAILED, finished_at: new Date(), error: message, events_pulled: counters.pulled, events_pushed: counters.pushed, events_deleted: counters.deleted, conflicts: counters.conflicts } });
            }
        } finally {
            this.running.delete(connectionId);
        }
    }

    /** Composio triggers (Google change notifications) for the account; created once, retried on later syncs when missing. */
    async ensureTriggers(connectionId: string) {
        const conn = await this.prisma.calendarConnection.findUnique({ where: { id: connectionId } });
        if (!conn?.composio_account_id || conn.composio_trigger_ids.length) return;
        const ids: string[] = [];
        for (const slug of this.adapter(conn.provider).triggers) {
            const id = await this.composio.upsertTrigger(slug, conn.composio_account_id, composioUserId(conn));
            if (id) ids.push(id);
        }
        if (ids.length) await this.prisma.calendarConnection.update({ where: { id: conn.id }, data: { composio_trigger_ids: ids } });
    }

    private isAuthError(err: unknown) {
        return err instanceof ComposioError && (err.status === 401 || err.status === 403 || err.code === 'ConnectedAccount_Expired');
    }

    /** The member behind a personal connection, with their real permissions (sync acts as them, channel automation). */
    private ownerContext(conn: Connection): Promise<OrgContext> {
        return this.authz.contextFor({ organization_id: conn.organization_id, membership_id: conn.membership_id, channel: 'automation' });
    }

    // ------------------------------------------------------------------ calendars on the account

    /**
     * Refresh the remote calendars. New ones get sync on when the account owns / writes them (default on, user choice),
     * off for read-only subscriptions. Enabled calendars are linked to a local calendar: a member's primary calendar to
     * their default personal calendar, the others to new EXTERNAL calendars.
     */
    async discover(conn: Connection) {
        const adapter = this.adapter(conn.provider);
        const listed = await adapter.listCalendars(conn.composio_account_id as string);
        const existing = new Map(conn.calendars.map((c) => [c.external_id, c]));
        const { keep: remote, dropped } = collapseLanguageVariants(listed, await this.preferredLanguage(conn), existing);
        // Language copies of a public calendar the member does not sync are not listed; synced ones stay (their choice).
        for (const id of dropped) {
            const row = existing.get(id);
            if (row && !row.sync_enabled && !(await this.prisma.calendarEventSyncMapping.count({ where: { connection_calendar_id: row.id } }))) {
                await this.prisma.calendarConnectionCalendar.delete({ where: { id: row.id } });
            }
        }
        for (const r of remote) {
            const row = existing.get(r.external_id);
            if (row) {
                await this.prisma.calendarConnectionCalendar.update({ where: { id: row.id }, data: { name: r.name, color: r.color, is_primary: r.is_primary, access_role: r.access_role } });
            } else {
                const writable = r.access_role === 'owner' || r.access_role === 'writer';
                await this.prisma.calendarConnectionCalendar.create({
                    data: {
                        connection_id: conn.id, external_id: r.external_id, name: r.name, color: r.color, is_primary: r.is_primary, access_role: r.access_role,
                        sync_enabled: writable, direction: writable ? conn.default_direction : CalendarSyncDirection.PULL_ONLY,
                    },
                });
            }
        }
        this.discovered.set(conn.id, Date.now());
        await this.linkCalendars(conn.id);
    }

    /** The member's language (profile language / locale), else the organization's default language. */
    private async preferredLanguage(conn: { organization_id: string; membership_id: string | null }) {
        const m = conn.membership_id ? await this.prisma.membership.findUnique({ where: { id: conn.membership_id }, select: { user: { select: { language: true, locale: true } } } }) : null;
        const org = await this.prisma.organization.findUnique({ where: { id: conn.organization_id }, select: { default_language: true } });
        return (m?.user.language || m?.user.locale || org?.default_language || 'en').toLowerCase().split(/[-_]/)[0];
    }

    /** Give every enabled remote calendar a local calendar, and the member a default target when they have none. */
    async linkCalendars(connectionId: string) {
        const conn = await this.prisma.calendarConnection.findUniqueOrThrow({ where: { id: connectionId }, include: { calendars: true } });
        const ctx = await this.ownerContext(conn);
        const ordered = [...conn.calendars].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
        for (const cc of ordered) {
            if (!cc.sync_enabled || cc.calendar_id) continue;
            let calendarId: string | null = null;
            if (conn.membership_id && cc.is_primary) {
                const personal = await this.access.ensurePersonal(ctx, conn.membership_id);
                const taken = await this.prisma.calendarConnectionCalendar.count({ where: { calendar_id: personal.id, sync_enabled: true, id: { not: cc.id } } });
                if (!taken) calendarId = personal.id;
            }
            if (!calendarId) {
                const created = await this.prisma.calendar.create({
                    data: {
                        organization_id: conn.organization_id, kind: CalendarKind.EXTERNAL, name: cc.name, color: cc.color ?? 'neutral', owner_membership_id: conn.membership_id,
                        default_visibility: CalendarEventVisibility.TEAM, free_busy_only: cc.free_busy_only, created_by_user_id: ctx.user_id,
                    },
                });
                calendarId = created.id;
            }
            await this.prisma.calendarConnectionCalendar.update({ where: { id: cc.id }, data: { calendar_id: calendarId } });
        }
        if (conn.membership_id) await this.ensureDefaultTarget(conn.organization_id, conn.membership_id);
    }

    /** At most one default target per member: keep the current one, else the first enabled primary (two-way / push). */
    async ensureDefaultTarget(organizationId: string, membershipId: string) {
        const all = await this.prisma.calendarConnectionCalendar.findMany({
            where: { connection: { organization_id: organizationId, membership_id: membershipId, status: { in: [CalendarConnectionStatus.ACTIVE, CalendarConnectionStatus.PAUSED, CalendarConnectionStatus.ERROR] } } },
            orderBy: [{ is_primary: 'desc' }, { created_at: 'asc' }],
        });
        const usable = all.filter((c) => c.sync_enabled && c.calendar_id && c.direction !== CalendarSyncDirection.PULL_ONLY);
        const current = all.filter((c) => c.is_default_target);
        if (current.length === 1 && usable.some((c) => c.id === current[0].id)) return;
        const pick = usable[0] ?? null;
        await this.prisma.calendarConnectionCalendar.updateMany({ where: { id: { in: all.map((c) => c.id) }, ...(pick && { NOT: { id: pick.id } }) }, data: { is_default_target: false } });
        if (pick) await this.prisma.calendarConnectionCalendar.update({ where: { id: pick.id }, data: { is_default_target: true } });
    }

    // ------------------------------------------------------------------ pull

    private async pull(conn: Connection, cc: ConnCalendar, ctx: OrgContext, n: Counters) {
        const adapter = this.adapter(conn.provider);
        const account = conn.composio_account_id as string;
        const changes = await adapter.listChanges(account, cc.external_id, cc.sync_cursor);
        const mappings = await this.prisma.calendarEventSyncMapping.findMany({ where: { connection_calendar_id: cc.id } });
        const byExternal = new Map(mappings.map((m) => [m.external_id, m]));
        const seen = new Set<string>();
        const tz = await this.calendarZone(cc, conn);
        const horizon = Date.now() - SYNC_PAST_DAYS * 86_400_000;
        const masters = changes.events.filter((e) => !e.recurring_master_id);
        const instances = changes.events.filter((e) => !!e.recurring_master_id);

        for (const ev of [...masters, ...instances]) {
            seen.add(ev.id);
            try {
                let m = byExternal.get(ev.id) ?? null;
                if (!m && ev.app_ref && !ev.cancelled) m = await this.relink(cc, ev, byExternal);
                if (ev.cancelled) {
                    if (m) n.deleted += await this.remoteDeleted(conn, cc, ctx, m);
                    else if (ev.recurring_master_id) await this.remoteOccurrenceCancelled(cc, ctx, byExternal.get(ev.recurring_master_id) ?? null, ev);
                    continue;
                }
                if (ev.recurring_master_id && !m) {
                    const master = byExternal.get(ev.recurring_master_id) ?? null;
                    if (master && conn.provider === CalendarProvider.MICROSOFT) continue; // occurrences of a series the app pushed
                    if (master?.source === EVENT && conn.provider === CalendarProvider.GOOGLE) {
                        n.pulled += await this.remoteException(conn, cc, ctx, master, ev, tz, byExternal);
                        continue;
                    }
                }
                if (!ev.recurring_master_id && ev.recurrence_rule && !this.supportedRule(ev.recurrence_rule)) {
                    n.pulled += await this.expandUnsupported(conn, cc, ctx, ev, tz, byExternal);
                    continue;
                }
                if (m) {
                    n.pulled += await this.remoteChanged(conn, cc, ctx, m, ev, tz, n);
                    continue;
                }
                if (!ev.recurrence_rule && ev.ends_at.getTime() < horizon) continue;
                await this.createFromRemote(conn, cc, ev, tz, byExternal);
                n.pulled++;
            } catch (err) {
                n.errors.push(`${ev.title}: ${(err as Error).message}`.slice(0, 300));
            }
        }

        // A full listing: mapped events the provider no longer has were deleted there (only inside the listed window).
        if (changes.full) {
            for (const m of mappings) {
                if (seen.has(m.external_id) || m.status === CalendarSyncMappingStatus.DELETED_REMOTELY) continue;
                if (m.status === CalendarSyncMappingStatus.DETACHED) {
                    await this.prisma.calendarEventSyncMapping.delete({ where: { id: m.id } });
                    continue;
                }
                if (changes.window && !(await this.inWindow(m, changes.window))) continue;
                n.deleted += await this.remoteDeleted(conn, cc, ctx, m);
            }
        }
        await this.prisma.calendarConnectionCalendar.update({ where: { id: cc.id }, data: { sync_cursor: changes.cursor } });
    }

    private supportedRule(rule: string) {
        const parsed = parseRRule(rule);
        if (!parsed) return false;
        const keys = rule.replace(/^RRULE:/i, '').split(';').map((p) => p.split('=')[0].toUpperCase());
        // Only the local subset (FREQ, INTERVAL, COUNT, UNTIL, BYDAY for weekly) is stored as a rule.
        return keys.every((k) => ['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST'].includes(k)) && (parsed.freq === 'WEEKLY' || !keys.includes('BYDAY'));
    }

    private async calendarZone(cc: ConnCalendar, conn: Connection) {
        const cal = cc.calendar_id ? await this.prisma.calendar.findUnique({ where: { id: cc.calendar_id }, select: { timezone: true } }) : null;
        if (isValidZone(cal?.timezone)) return cal.timezone as string;
        if (conn.membership_id) return this.access.timezoneOf({ organization_id: conn.organization_id, membership_id: conn.membership_id } as OrgContext);
        const org = await this.prisma.organization.findUnique({ where: { id: conn.organization_id }, select: { default_timezone: true } });
        return isValidZone(org?.default_timezone) ? (org.default_timezone as string) : 'UTC';
    }

    /** All-day remote dates are floating: midnight of the same calendar date in the local calendar's zone. */
    private localTimes(ev: RemoteEvent, tz: string) {
        if (!ev.all_day) return { starts_at: ev.starts_at, ends_at: ev.ends_at > ev.starts_at ? ev.ends_at : new Date(ev.starts_at.getTime() + 30 * 60_000), timezone: isValidZone(ev.timezone) ? ev.timezone : tz };
        const d = (x: Date) => DateTime.fromJSDate(x, { zone: 'UTC' }).toISODate() as string;
        const starts = DateTime.fromISO(d(ev.starts_at), { zone: tz });
        let ends = DateTime.fromISO(d(ev.ends_at), { zone: tz });
        if (ends <= starts) ends = starts.plus({ days: 1 });
        return { starts_at: starts.toJSDate(), ends_at: ends.toJSDate(), timezone: tz };
    }

    private async inWindow(m: Mapping, window: { from: Date; to: Date }) {
        if (m.source !== EVENT) return true;
        const e = await this.prisma.calendarEvent.findUnique({ where: { id: m.source_id }, select: { starts_at: true, ends_at: true, recurrence_rule: true } });
        if (!e) return true;
        return !!e.recurrence_rule || (e.ends_at > window.from && e.starts_at < window.to);
    }

    /** A remote event carries the app reference but its mapping was lost: link it again. */
    private async relink(cc: ConnCalendar, ev: RemoteEvent, byExternal: Map<string, Mapping>) {
        const ref = ev.app_ref as NonNullable<RemoteEvent['app_ref']>;
        const existing = await this.prisma.calendarEventSyncMapping.findUnique({ where: { connection_calendar_id_source_source_id: { connection_calendar_id: cc.id, source: ref.source, source_id: ref.source_id } } });
        if (existing) return existing;
        const m = await this.prisma.calendarEventSyncMapping.create({ data: { connection_calendar_id: cc.id, source: ref.source, source_id: ref.source_id, external_id: ev.id, external_ical_uid: ev.ical_uid, external_etag: ev.etag, external_updated_at: ev.updated_at } });
        byExternal.set(ev.id, m);
        return m;
    }

    private async createFromRemote(conn: Connection, cc: ConnCalendar, ev: RemoteEvent, tz: string, byExternal: Map<string, Mapping>, extra: Partial<Prisma.CalendarEventUncheckedCreateInput> = {}) {
        const t = this.localTimes(ev, tz);
        const rule = !extra.recurring_event_id && ev.recurrence_rule && this.supportedRule(ev.recurrence_rule) ? ev.recurrence_rule.replace(/^RRULE:/i, '') : null;
        const owner = conn.membership_id;
        const event = await this.prisma.$transaction(async (tx) => {
            const created = await tx.calendarEvent.create({
                data: {
                    organization_id: conn.organization_id, calendar_id: cc.calendar_id as string, title: ev.title.slice(0, 300), description: ev.description?.slice(0, 20000) ?? null,
                    status: CalendarEventStatus.CONFIRMED, starts_at: t.starts_at, ends_at: t.ends_at, all_day: ev.all_day, timezone: t.timezone,
                    recurrence_rule: rule, recurrence_exdates: rule ? ev.recurrence_exdates : [], recurrence_ends_at: rule ? seriesEndsAt(t.starts_at, t.ends_at, rule, t.timezone) : (extra.recurring_event_id ? t.ends_at : null),
                    organizer_membership_id: ev.organizer_self ? owner : null, organizer_email: ev.organizer_self ? null : ev.organizer_email,
                    visibility: ev.private ? CalendarEventVisibility.PRIVATE : CalendarEventVisibility.TEAM, shows_as_busy: ev.shows_as_busy, location: ev.location?.slice(0, 500) ?? null,
                    meeting_url: ev.meeting_url, meeting_external_id: ev.meeting_external_id, conferencing_provider: ev.conference as ConferencingProvider | null,
                    source: 'SYNCED', ...extra,
                },
            });
            if (owner) {
                const mine = conn.account_email ? ev.attendees.find((a) => a.email === conn.account_email?.toLowerCase()) : null;
                const member = await tx.membership.findUnique({ where: { id: owner }, select: { user: { select: { email: true, display_name: true, first_name: true, last_name: true } } } });
                const email = (member?.user.email ?? conn.account_email ?? `${owner}@member.invalid`).toLowerCase();
                await tx.calendarEventAttendee.create({
                    data: {
                        event_id: created.id, kind: CalendarAttendeeKind.MEMBER, membership_id: owner, email, is_organizer: ev.organizer_self,
                        response: ev.organizer_self ? CalendarAttendeeResponse.ACCEPTED : (mine?.response as CalendarAttendeeResponse | undefined) ?? CalendarAttendeeResponse.NEEDS_ACTION, invited_at: new Date(),
                    },
                });
                const others = ev.attendees.filter((a) => a.email !== email && a.email !== conn.account_email?.toLowerCase()).slice(0, 200);
                if (others.length) {
                    await tx.calendarEventAttendee.createMany({ data: others.map((a) => ({ event_id: created.id, kind: CalendarAttendeeKind.EXTERNAL, email: a.email, name: a.name, response: a.response as CalendarAttendeeResponse, invited_at: new Date() })), skipDuplicates: true });
                }
            }
            if (conn.sync_reminders && ev.reminders?.length) {
                await tx.calendarEventReminder.createMany({
                    data: ev.reminders.map((r) => ({ event_id: created.id, membership_id: owner, method: toLocalMethod(r.method), minutes_before: r.minutes, scheduled_at: this.calendarEvents.reminderAt(created, r.minutes) })),
                    skipDuplicates: true,
                });
            }
            return created;
        });
        const m = await this.prisma.calendarEventSyncMapping.create({
            data: { connection_calendar_id: cc.id, source: EVENT, source_id: event.id, external_id: ev.id, external_ical_uid: ev.ical_uid, external_etag: ev.etag, external_updated_at: ev.updated_at, local_synced_version: event.updated_at, last_pulled_at: new Date() },
        });
        byExternal.set(ev.id, m);
        await this.audit.record(await this.systemish(conn), 'calendar_event.created', { resource_type: 'calendar_event', resource_id: event.id, metadata: { via: 'calendar_sync', provider: conn.provider, calendar: cc.name, title: event.title } });
        return event;
    }

    /** Remote change of a mapped item (event or another source); newer side wins on conflict. */
    private async remoteChanged(conn: Connection, cc: ConnCalendar, ctx: OrgContext, m: Mapping, ev: RemoteEvent, tz: string, n: Counters): Promise<number> {
        if (m.status === CalendarSyncMappingStatus.DELETED_REMOTELY || m.status === CalendarSyncMappingStatus.DETACHED) return 0;
        if (m.external_updated_at && ev.updated_at && ev.updated_at <= m.external_updated_at) return 0;
        const touch = (data: Partial<Prisma.CalendarEventSyncMappingUncheckedUpdateInput> = {}) =>
            this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { external_etag: ev.etag, external_updated_at: ev.updated_at, last_pulled_at: new Date(), status: CalendarSyncMappingStatus.SYNCED, last_error: null, ...data } });

        if (m.source !== EVENT) {
            const src = this.sources.syncSources().find((s) => s.mapping_source === m.source);
            const applied = src ? await src.applyRemote(ctx, m.source_id, ev).catch(() => false) : false;
            const version = applied ? await this.sourceVersion(m.source, m.source_id) : m.local_synced_version;
            await touch({ local_synced_version: version });
            return applied ? 1 : 0;
        }

        const e = await this.prisma.calendarEvent.findUnique({ where: { id: m.source_id }, include: { reminders: true, attendees: { select: { membership_id: true, response: true } } } });
        if (!e) return 0;
        // Events the owner only attends (pushed to their default target) change in the app only if they may edit them.
        if (e.calendar_id !== cc.calendar_id && conn.membership_id) {
            const role = await this.access.roleOn(ctx, e.calendar_id);
            if (!this.calendarEvents.canEdit(ctx, e, role?.role)) {
                await touch();
                return 0;
            }
        }
        const localChanged = !!m.local_synced_version && e.updated_at > m.local_synced_version;
        if (localChanged) {
            n.conflicts++;
            const remoteNewer = (ev.updated_at?.getTime() ?? 0) > e.updated_at.getTime();
            const loser = remoteNewer ? { side: 'app', title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, location: e.location } : { side: 'provider', title: ev.title, starts_at: ev.starts_at, ends_at: ev.ends_at, location: ev.location };
            await this.audit.record(ctx, 'calendar.sync_overwritten', { resource_type: 'calendar_event', resource_id: e.id, metadata: { provider: conn.provider, calendar: cc.name, kept: remoteNewer ? 'provider' : 'app', overwritten: loser } });
            await touch({ conflict_snapshot: loser as Prisma.InputJsonValue, ...(remoteNewer ? {} : { status: CalendarSyncMappingStatus.PENDING_PUSH }) });
            if (!remoteNewer) return 0; // the push that follows writes the app's version to the provider
        }
        const updated = await this.applyToEvent(conn, ctx, e, ev, tz);
        await touch({ local_synced_version: updated.updated_at });
        return 1;
    }

    private async applyToEvent(conn: Connection, ctx: OrgContext, e: LocalEvent, ev: RemoteEvent, tz: string) {
        const t = this.localTimes(ev, e.timezone || tz);
        const isMaster = !!e.recurrence_rule || (!e.recurring_event_id && !!ev.recurrence_rule);
        const rule = isMaster && ev.recurrence_rule && this.supportedRule(ev.recurrence_rule) ? ev.recurrence_rule.replace(/^RRULE:/i, '') : isMaster ? e.recurrence_rule : null;
        const timeChanged = t.starts_at.getTime() !== e.starts_at.getTime() || t.ends_at.getTime() !== e.ends_at.getTime() || rule !== e.recurrence_rule;
        const placeChanged = (ev.location ?? null) !== e.location || (ev.meeting_url ?? e.meeting_url) !== e.meeting_url;
        const data: Prisma.CalendarEventUncheckedUpdateInput = {
            title: ev.title.slice(0, 300), description: ev.description?.slice(0, 20000) ?? null, location: ev.location?.slice(0, 500) ?? null,
            starts_at: t.starts_at, ends_at: t.ends_at, all_day: ev.all_day, timezone: t.timezone, shows_as_busy: ev.shows_as_busy,
            ...(ev.private && e.visibility !== CalendarEventVisibility.PRIVATE && { visibility: CalendarEventVisibility.PRIVATE }),
            ...(ev.meeting_url && { meeting_url: ev.meeting_url, meeting_external_id: ev.meeting_external_id, conferencing_provider: (ev.conference as ConferencingProvider | null) ?? e.conferencing_provider }),
            ...(isMaster && { recurrence_rule: rule, recurrence_exdates: ev.recurrence_exdates.length ? ev.recurrence_exdates : e.recurrence_exdates, recurrence_ends_at: seriesEndsAt(t.starts_at, t.ends_at, rule, t.timezone) }),
            ...(!isMaster && e.recurring_event_id && { recurrence_ends_at: t.ends_at }),
            ...((timeChanged || placeChanged) && { sequence: { increment: 1 } }),
        };
        const updated = await this.prisma.$transaction(async (tx) => {
            const row = await tx.calendarEvent.update({ where: { id: e.id }, data });
            if (conn.sync_reminders && ev.reminders) {
                // Provider reminders are the owner's own (personal) reminders on the event; organization calendars keep the event defaults.
                const scope = conn.membership_id ?? null;
                await tx.calendarEventReminder.deleteMany({ where: { event_id: e.id, membership_id: scope } });
                if (ev.reminders.length) await tx.calendarEventReminder.createMany({ data: ev.reminders.map((r) => ({ event_id: e.id, membership_id: scope, method: toLocalMethod(r.method), minutes_before: r.minutes, scheduled_at: this.calendarEvents.reminderAt(row, r.minutes) })), skipDuplicates: true });
            }
            if (timeChanged) {
                const rows = await tx.calendarEventReminder.findMany({ where: { event_id: e.id } });
                for (const r of rows) await tx.calendarEventReminder.update({ where: { id: r.id }, data: { scheduled_at: this.calendarEvents.reminderAt(row, r.minutes_before), sent_at: null } });
            }
            return row;
        });
        await this.audit.record(ctx, 'calendar_event.updated', { resource_type: 'calendar_event', resource_id: e.id, metadata: { via: 'calendar_sync', provider: conn.provider, before: { title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, location: e.location }, after: { title: updated.title, starts_at: updated.starts_at, ends_at: updated.ends_at, location: updated.location } } });
        if (timeChanged || placeChanged) {
            const watchers = e.attendees.map((a) => a.membership_id).filter((x): x is string => !!x && x !== conn.membership_id);
            this.events.publish(ctx, {
                event_key: 'calendar.event_updated', module: ModuleKey.CALENDAR, entity_type: 'CALENDAR_EVENT', entity_id: e.id,
                payload: { title: updated.title, entity_label: updated.title, link: `/calendar/events/${e.id}`, via: 'calendar_sync', watcher_membership_ids: watchers, notification_body: this.calendarEvents.whenText(updated.starts_at, updated.timezone, updated.all_day) },
                changes: { starts_at: updated.starts_at, ends_at: updated.ends_at, location: updated.location },
            });
        }
        return updated;
    }

    /** Google exception of a series the app has: an exception row (+ EXDATE on the series), like an edit of one occurrence. */
    private async remoteException(conn: Connection, cc: ConnCalendar, ctx: OrgContext, master: Mapping, ev: RemoteEvent, tz: string, byExternal: Map<string, Mapping>) {
        const series = await this.prisma.calendarEvent.findUnique({ where: { id: master.source_id } });
        if (!series?.recurrence_rule || !ev.original_start) {
            await this.createFromRemote(conn, cc, ev, tz, byExternal);
            return 1;
        }
        if (!(await this.mayEditFromRemote(conn, cc, ctx, series))) return 0;
        const at = ev.original_start;
        const existing = await this.prisma.calendarEvent.findFirst({ where: { recurring_event_id: series.id, original_start_at: at } });
        if (existing) {
            const m = await this.prisma.calendarEventSyncMapping.create({ data: { connection_calendar_id: cc.id, source: EVENT, source_id: existing.id, external_id: ev.id, external_ical_uid: ev.ical_uid, local_synced_version: existing.updated_at } }).catch(() => null);
            if (m) {
                byExternal.set(ev.id, m);
                const full = await this.prisma.calendarEvent.findUniqueOrThrow({ where: { id: existing.id }, include: { reminders: true, attendees: { select: { membership_id: true, response: true } } } });
                const updated = await this.applyToEvent(conn, ctx, full, ev, tz);
                await this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { external_updated_at: ev.updated_at, external_etag: ev.etag, local_synced_version: updated.updated_at } });
            }
            return 1;
        }
        await this.createFromRemote(conn, cc, ev, tz, byExternal, {
            recurring_event_id: series.id, original_start_at: at, organizer_membership_id: series.organizer_membership_id, visibility: series.visibility, project_id: series.project_id, company_id: series.company_id, source: series.source,
        });
        if (!series.recurrence_exdates.some((d) => d.getTime() === at.getTime())) {
            const row = await this.prisma.calendarEvent.update({ where: { id: series.id }, data: { recurrence_exdates: { push: at } } });
            await this.prisma.calendarEventSyncMapping.update({ where: { id: master.id }, data: { local_synced_version: row.updated_at } });
        }
        return 1;
    }

    /** One occurrence deleted on the provider: EXDATE on the local series. */
    private async remoteOccurrenceCancelled(cc: ConnCalendar, ctx: OrgContext, master: Mapping | null, ev: RemoteEvent) {
        if (!master || master.source !== EVENT || !ev.original_start) return;
        const series = await this.prisma.calendarEvent.findUnique({ where: { id: master.source_id } });
        if (!series?.recurrence_rule || series.recurrence_exdates.some((d) => d.getTime() === ev.original_start?.getTime())) return;
        const conn = await this.prisma.calendarConnection.findUniqueOrThrow({ where: { id: cc.connection_id }, include: { calendars: true } });
        if (!(await this.mayEditFromRemote(conn, cc, ctx, series))) return;
        const row = await this.prisma.calendarEvent.update({ where: { id: series.id }, data: { recurrence_exdates: { push: ev.original_start }, sequence: { increment: 1 } } });
        await this.prisma.calendarEventSyncMapping.update({ where: { id: master.id }, data: { local_synced_version: row.updated_at } });
        await this.audit.record(ctx, 'calendar_event.occurrence_cancelled', { resource_type: 'calendar_event', resource_id: series.id, metadata: { occurrence_start: ev.original_start, via: 'calendar_sync' } });
    }

    private async mayEditFromRemote(conn: Connection, cc: ConnCalendar, ctx: OrgContext, e: { calendar_id: string; organizer_membership_id: string | null; visibility: CalendarEventVisibility }) {
        if (e.calendar_id === cc.calendar_id) return true;
        if (!conn.membership_id) return false;
        const role = await this.access.roleOn(ctx, e.calendar_id);
        return this.calendarEvents.canEdit(ctx, e, role?.role);
    }

    /** Series whose rule the app cannot store (yearly, nth weekday …): their occurrences in the window become single events. */
    private async expandUnsupported(conn: Connection, cc: ConnCalendar, ctx: OrgContext, master: RemoteEvent, tz: string, byExternal: Map<string, Mapping>) {
        const adapter = this.adapter(conn.provider);
        const from = new Date(Date.now() - SYNC_PAST_DAYS * 86_400_000);
        const to = new Date(Date.now() + SYNC_FUTURE_DAYS * 86_400_000);
        const instances = await adapter.listInstances(conn.composio_account_id as string, cc.external_id, master.id, from, to);
        const keep = new Set(instances.map((i) => i.id));
        let count = 0;
        for (const i of instances) {
            const m = byExternal.get(i.id);
            if (m) count += await this.remoteChanged(conn, cc, ctx, m, { ...i, updated_at: master.updated_at ?? i.updated_at }, tz, { pulled: 0, pushed: 0, deleted: 0, conflicts: 0, errors: [] });
            else {
                await this.createFromRemote(conn, cc, { ...i, recurrence_rule: null, recurring_master_id: null }, tz, byExternal);
                count++;
            }
        }
        // Occurrences removed from the series.
        for (const [externalId, m] of byExternal) {
            if (externalId.startsWith(`${master.id}_`) && !keep.has(externalId)) await this.remoteDeleted(conn, cc, ctx, m);
        }
        return count;
    }

    /**
     * Deleted on the provider. Pulled events are deleted; app events of the linked calendar are cancelled (attendees are
     * told); items the owner only attends and other sources (reminders, calls) keep living in the app — they are just not
     * pushed again.
     */
    private async remoteDeleted(conn: Connection, cc: ConnCalendar, ctx: OrgContext, m: Mapping): Promise<number> {
        const markGone = () => this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { status: CalendarSyncMappingStatus.DELETED_REMOTELY, last_pulled_at: new Date() } });
        // A kept copy of a deleted app item was deleted there too: nothing left to track.
        if (m.status === CalendarSyncMappingStatus.DETACHED) {
            await this.prisma.calendarEventSyncMapping.delete({ where: { id: m.id } });
            return 0;
        }
        if (m.source !== EVENT) {
            await markGone();
            return 0;
        }
        const e = await this.prisma.calendarEvent.findUnique({ where: { id: m.source_id }, include: { attendees: { select: { membership_id: true } } } });
        if (!e) {
            await this.prisma.calendarEventSyncMapping.delete({ where: { id: m.id } });
            return 0;
        }
        if (e.calendar_id !== cc.calendar_id) {
            await markGone();
            return 0;
        }
        if (e.source === 'SYNCED' && !(await this.prisma.calendarEventSyncMapping.count({ where: { source: EVENT, source_id: e.id, id: { not: m.id } } }))) {
            await this.prisma.calendarEvent.delete({ where: { id: e.id } });
            await this.prisma.calendarEventSyncMapping.delete({ where: { id: m.id } });
            await this.audit.record(ctx, 'calendar_event.deleted', { resource_type: 'calendar_event', resource_id: e.id, metadata: { via: 'calendar_sync', provider: conn.provider, title: e.title } });
            return 1;
        }
        if (e.status !== CalendarEventStatus.CANCELLED) {
            await this.prisma.calendarEvent.update({ where: { id: e.id }, data: { status: CalendarEventStatus.CANCELLED, cancelled_at: new Date(), cancelled_by_user_id: ctx.user_id, cancellation_reason: `Deleted in ${conn.provider === CalendarProvider.GOOGLE ? 'Google Calendar' : 'Outlook'}`, sequence: { increment: 1 } } });
            await this.audit.record(ctx, 'calendar_event.cancelled', { resource_type: 'calendar_event', resource_id: e.id, metadata: { via: 'calendar_sync', provider: conn.provider, title: e.title } });
            const watchers = e.attendees.map((a) => a.membership_id).filter((x): x is string => !!x && x !== conn.membership_id);
            this.events.publish(ctx, {
                event_key: 'calendar.event_cancelled', module: ModuleKey.CALENDAR, entity_type: 'CALENDAR_EVENT', entity_id: e.id,
                payload: { title: e.title, entity_label: e.title, watcher_membership_ids: watchers, link: `/calendar/events/${e.id}`, notification_title: `${e.title} was cancelled`, via: 'calendar_sync' },
            });
        }
        await markGone();
        return 1;
    }

    private async sourceVersion(source: string, id: string): Promise<Date | null> {
        if (source === 'message_reminder') return (await this.prisma.messageReminder.findUnique({ where: { id }, select: { updated_at: true } }))?.updated_at ?? null;
        if (source === 'crm_activity') return (await this.prisma.crmActivity.findUnique({ where: { id }, select: { updated_at: true } }))?.updated_at ?? null;
        return null;
    }

    private async systemish(conn: Connection) {
        return this.ownerContext(conn);
    }

    // ------------------------------------------------------------------ push

    private async push(conn: Connection, cc: ConnCalendar, ctx: OrgContext, n: Counters, only?: string) {
        const adapter = this.adapter(conn.provider);
        const account = conn.composio_account_id as string;
        const from = new Date(Date.now() - SYNC_PAST_DAYS * 86_400_000);
        const to = new Date(Date.now() + SYNC_FUTURE_DAYS * 86_400_000);
        const desired = await this.desired(conn, cc, from, to, only);
        const mappings = await this.prisma.calendarEventSyncMapping.findMany({ where: { connection_calendar_id: cc.id, ...(only && { source: EVENT, source_id: only }) } });
        const byKey = new Map(mappings.map((m) => [`${m.source}:${m.source_id}`, m]));

        for (const d of desired.values()) {
            const m = byKey.get(`${d.source}:${d.id}`);
            if (m?.status === CalendarSyncMappingStatus.DELETED_REMOTELY || m?.status === CalendarSyncMappingStatus.DETACHED) continue;
            const input: RemoteEventInput = { ...d.input, app_ref: { source: d.source, source_id: d.id } };
            try {
                if (!m) {
                    const remote = await adapter.create(account, cc.external_id, input);
                    const version = await this.afterPush(d, remote);
                    await this.prisma.calendarEventSyncMapping.create({ data: { connection_calendar_id: cc.id, source: d.source, source_id: d.id, external_id: remote.id, external_ical_uid: remote.ical_uid, external_etag: remote.etag, external_updated_at: remote.updated_at, local_synced_version: version ?? d.updated_at, last_pushed_at: new Date() } });
                    n.pushed++;
                } else if (!m.local_synced_version || d.updated_at > m.local_synced_version || m.status === CalendarSyncMappingStatus.PENDING_PUSH || m.status === CalendarSyncMappingStatus.FAILED) {
                    let remote: RemoteEvent;
                    try {
                        remote = await adapter.update(account, cc.external_id, m.external_id, input);
                    } catch (err) {
                        // Gone on the provider while the app changed it: create it again.
                        if (!(err instanceof ComposioError && (err.status === 404 || err.status === 410))) throw err;
                        remote = await adapter.create(account, cc.external_id, input);
                    }
                    const version = await this.afterPush(d, remote);
                    await this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { external_id: remote.id, external_etag: remote.etag, external_updated_at: remote.updated_at, local_synced_version: version ?? d.updated_at, last_pushed_at: new Date(), status: CalendarSyncMappingStatus.SYNCED, last_error: null } });
                    n.pushed++;
                }
            } catch (err) {
                if (this.isAuthError(err)) throw err;
                const message = (err as Error).message.slice(0, 500);
                n.errors.push(`${d.input.title}: ${message}`.slice(0, 300));
                if (m) await this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { status: CalendarSyncMappingStatus.FAILED, last_error: message } });
            }
        }

        // Mapped items that no longer belong here: remove the remote copy (items only outside the window stay).
        for (const m of mappings) {
            if (desired.has(`${m.source}:${m.source_id}`) || m.status === CalendarSyncMappingStatus.DELETED_REMOTELY || m.status === CalendarSyncMappingStatus.DETACHED) continue;
            if (!(await this.shouldRemove(conn, cc, m, from, to))) continue;
            // The member deleted the reminder in the app but keeps the provider copy (setting off): stop tracking it, leave it there.
            if (m.source !== EVENT && !conn.remove_deleted_reminders && (await this.sourceDeleted(conn, m))) {
                await this.prisma.calendarEventSyncMapping.update({ where: { id: m.id }, data: { status: CalendarSyncMappingStatus.DETACHED, last_error: null } });
                continue;
            }
            try {
                await adapter.remove(account, cc.external_id, m.external_id);
                await this.prisma.calendarEventSyncMapping.delete({ where: { id: m.id } });
                n.deleted++;
            } catch (err) {
                if (this.isAuthError(err)) throw err;
                n.errors.push(`remove: ${(err as Error).message}`.slice(0, 300));
            }
        }
    }

    /** After a push: a requested Meet / Teams link created by the provider is written back on the event. */
    private async afterPush(d: Desired, remote: RemoteEvent): Promise<Date | null> {
        if (d.source !== EVENT || !d.event || !d.input.create_conference || !remote.meeting_url) return null;
        const row = await this.prisma.calendarEvent.update({ where: { id: d.event.id }, data: { meeting_url: remote.meeting_url, meeting_external_id: remote.meeting_external_id } });
        return row.updated_at;
    }

    private async sourceDeleted(conn: Connection, m: Mapping) {
        const src = this.sources.syncSources().find((s) => s.mapping_source === m.source);
        return !!src && (await src.deleted(conn.organization_id, [m.source_id])).has(m.source_id);
    }

    private async shouldRemove(conn: Connection, cc: ConnCalendar, m: Mapping, from: Date, to: Date) {
        if (m.source === EVENT) {
            const e = await this.prisma.calendarEvent.findUnique({ where: { id: m.source_id }, select: { status: true, starts_at: true, ends_at: true, recurrence_rule: true, recurrence_ends_at: true } });
            if (!e || e.status === CalendarEventStatus.CANCELLED) return true;
            const inWindow = e.recurrence_rule ? (!e.recurrence_ends_at || e.recurrence_ends_at > from) && e.starts_at < to : e.ends_at > from && e.starts_at < to;
            return inWindow; // still in the window but not desired = moved away / declined / unshared
        }
        if (!conn.membership_id) return true;
        const src = this.sources.syncSources().find((s) => s.mapping_source === m.source);
        if (!src) return true;
        const keep = await src.stillSynced(conn.organization_id, conn.membership_id, cc.is_default_target ? conn.push_sources : [], [m.source_id]);
        return !keep.has(m.source_id);
    }

    /** What this remote calendar should hold: its linked calendar's events, and on the default target the member's other items. */
    private async desired(conn: Connection, cc: ConnCalendar, from: Date, to: Date, only?: string): Promise<Map<string, Desired>> {
        const out = new Map<string, Desired>();
        const linkedIds = conn.membership_id
            ? (await this.prisma.calendarConnectionCalendar.findMany({ where: { sync_enabled: true, calendar_id: { not: null }, connection: { membership_id: conn.membership_id, organization_id: conn.organization_id } }, select: { calendar_id: true } })).map((r) => r.calendar_id as string)
            : [];
        const attended = !!conn.membership_id && cc.is_default_target && conn.push_sources.includes('attended_events');
        const me = conn.membership_id;
        const events = await this.prisma.calendarEvent.findMany({
            where: {
                organization_id: conn.organization_id,
                status: { not: CalendarEventStatus.CANCELLED },
                ...(only && { id: only }),
                AND: [
                    this.access.rangeWhere(from, to),
                    {
                        OR: [
                            { calendar_id: cc.calendar_id as string },
                            ...(attended && me ? [{
                                calendar_id: { notIn: linkedIds },
                                OR: [{ organizer_membership_id: me }, { attendees: { some: { membership_id: me, response: { not: CalendarAttendeeResponse.DECLINED } } } }],
                            }] : []),
                        ],
                    },
                ],
            },
            include: { reminders: true, attendees: { select: { membership_id: true, response: true } } },
            take: 3000,
        });
        // Pulled events of other connections are theirs to sync (no ping-pong between two providers of the same member).
        const foreign = events.filter((e) => e.source === 'SYNCED' && e.calendar_id !== cc.calendar_id).map((e) => e.id);
        const skip = new Set(foreign);
        for (const e of events) {
            if (skip.has(e.id)) continue;
            out.set(`${EVENT}:${e.id}`, { source: EVENT, id: e.id, updated_at: e.updated_at, input: this.eventInput(conn, e), event: e });
        }
        if (cc.is_default_target && me && !only) {
            for (const src of this.sources.syncSources()) {
                const items = await src.items(conn.organization_id, me, conn.push_sources, from, to);
                for (const i of items) out.set(`${src.mapping_source}:${i.id}`, { source: src.mapping_source, id: i.id, updated_at: i.updated_at, input: i.input });
            }
        }
        return out;
    }

    private eventInput(conn: Connection, e: LocalEvent): Omit<RemoteEventInput, 'app_ref'> {
        const wanted = conn.provider === CalendarProvider.GOOGLE ? ConferencingProvider.GOOGLE_MEET : ConferencingProvider.MICROSOFT_TEAMS;
        const reminders = conn.sync_reminders
            ? dedupe(e.reminders.filter((r) => !r.membership_id || r.membership_id === conn.membership_id).map((r) => ({ method: toRemoteMethod(r.method), minutes: r.minutes_before })))
            : null;
        const app = process.env.APP_URL ?? '';
        return {
            title: e.title,
            description: [e.description, app ? `${app}/calendar/events/${e.id}` : null].filter(Boolean).join('\n\n') || null,
            location: e.location,
            starts_at: e.starts_at,
            ends_at: e.ends_at,
            all_day: e.all_day,
            timezone: isValidZone(e.timezone) ? e.timezone : 'UTC',
            recurrence_rule: e.recurrence_rule,
            recurrence_exdates: e.recurrence_exdates,
            reminders,
            meeting_url: e.meeting_url,
            create_conference: e.conferencing_provider === wanted && !e.meeting_url,
            private: e.visibility === CalendarEventVisibility.PRIVATE,
            shows_as_busy: e.shows_as_busy,
        };
    }

    // ------------------------------------------------------------------ meeting links

    /**
     * Which video meetings the member can create on new events: Google Meet / Teams need a connection of that provider
     * whose calendar will receive the event (the default target, which also gets events the member organizes).
     */
    async conferencingOptions(ctx: OrgContext) {
        const me = ctx.membership_id;
        if (!me) return { google_meet: false, microsoft_teams: false };
        const targets = await this.prisma.calendarConnectionCalendar.findMany({
            where: { sync_enabled: true, calendar_id: { not: null }, direction: { not: CalendarSyncDirection.PULL_ONLY }, connection: { organization_id: ctx.organization_id, membership_id: me, status: CalendarConnectionStatus.ACTIVE, sync_enabled: true } },
            select: { is_default_target: true, connection: { select: { provider: true, push_sources: true } } },
        });
        const has = (p: CalendarProvider) => targets.some((t) => t.connection.provider === p);
        return { google_meet: has(CalendarProvider.GOOGLE), microsoft_teams: has(CalendarProvider.MICROSOFT) };
    }

    /**
     * Create the requested Meet / Teams link now: push the event to the organizer's calendar of that provider (the linked
     * calendar of the event, else the default target) and write the link back. Throws 400 when no such calendar exists.
     */
    async createMeetingLink(ctx: OrgContext, eventId: string, provider: ConferencingProvider) {
        const want = provider === ConferencingProvider.GOOGLE_MEET ? CalendarProvider.GOOGLE : provider === ConferencingProvider.MICROSOFT_TEAMS ? CalendarProvider.MICROSOFT : null;
        if (!want) return null;
        const e = await this.prisma.calendarEvent.findFirst({ where: { id: eventId, organization_id: ctx.organization_id }, select: { id: true, calendar_id: true, organizer_membership_id: true, meeting_url: true } });
        if (!e || e.meeting_url) return e?.meeting_url ?? null;
        const member = e.organizer_membership_id ?? ctx.membership_id;
        const candidates = await this.prisma.calendarConnectionCalendar.findMany({
            where: {
                sync_enabled: true, calendar_id: { not: null }, direction: { not: CalendarSyncDirection.PULL_ONLY },
                connection: { organization_id: ctx.organization_id, provider: want, status: CalendarConnectionStatus.ACTIVE, sync_enabled: true },
                OR: [{ calendar_id: e.calendar_id }, { is_default_target: true, connection: { membership_id: member ?? '__none__', push_sources: { has: 'attended_events' } } }],
            },
            include: { connection: { include: { calendars: true } } },
            orderBy: { is_default_target: 'asc' },
        });
        const target = candidates.find((c) => c.calendar_id === e.calendar_id) ?? candidates[0];
        if (!target) {
            const name = want === CalendarProvider.GOOGLE ? 'Google Calendar' : 'Microsoft 365';
            throw new BadRequestException({ message: `Connect ${name} and keep sync on to create ${want === CalendarProvider.GOOGLE ? 'Google Meet' : 'Teams'} links`, code: 'conference_unavailable' });
        }
        const counters: Counters = { pulled: 0, pushed: 0, deleted: 0, conflicts: 0, errors: [] };
        const { connection, ...cc } = target;
        await this.push(connection, cc, await this.ownerContext(connection), counters, e.id);
        if (counters.errors.length) throw new BadRequestException({ message: `The meeting link could not be created: ${counters.errors[0]}`, code: 'conference_failed' });
        return (await this.prisma.calendarEvent.findUnique({ where: { id: e.id }, select: { meeting_url: true } }))?.meeting_url ?? null;
    }
}

/**
 * Google's public calendars (holidays) exist once per language: `<lang>.<region>#holiday@group.v.calendar.google.com`.
 * An account subscribed to the same region in several languages gets the same events twice, so only one copy is offered:
 * one the member already syncs, else the member's language, else the first listed. Other calendars pass through.
 */
const PUBLIC_VARIANT = /^([a-z]{2,3}(?:[-_][a-z0-9]+)?)\.([^@]+)@group\.v\.calendar\.google\.com$/i;
export function collapseLanguageVariants<T extends { external_id: string }>(list: T[], language: string, existing: Map<string, { sync_enabled: boolean }>) {
    const groups = new Map<string, T[]>();
    const keep: T[] = [];
    for (const r of list) {
        const m = PUBLIC_VARIANT.exec(r.external_id);
        if (!m) {
            keep.push(r);
            continue;
        }
        const key = m[2].toLowerCase();
        groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    const dropped: string[] = [];
    for (const variants of groups.values()) {
        const lang = (r: T) => (PUBLIC_VARIANT.exec(r.external_id)?.[1] ?? '').toLowerCase().split(/[-_]/)[0];
        const synced = variants.filter((r) => existing.get(r.external_id)?.sync_enabled);
        const chosen = synced.length ? synced : [variants.find((r) => lang(r) === language) ?? variants[0]];
        keep.push(...chosen);
        dropped.push(...variants.filter((r) => !chosen.includes(r)).map((r) => r.external_id));
    }
    return { keep, dropped };
}

/** The Composio user that owns a connection's account: the member, or the organization for shared connections. */
export function composioUserId(c: { membership_id: string | null; organization_id: string }) {
    return c.membership_id ? `member:${c.membership_id}` : `org:${c.organization_id}`;
}

function dedupe(list: RemoteReminder[]) {
    const seen = new Set<string>();
    return list.filter((r) => {
        const k = `${r.method}:${r.minutes}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}
