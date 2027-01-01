import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CalendarItem, CalendarSourceDefinition, CalendarSourceSync, SourceBusy } from './interfaces/calendar-source.interface';
import { ReminderSources } from './reminder.sources';
import { DateSources } from './date.sources';
import { CalendarItemsQuery } from '../dto/calendar-sources.dto';

const MAX_RANGE_DAYS = 120;

/**
 * 19 §5–7 — registry of calendar sources: the calendar's own events, the always-on reminders group (standalone reminders,
 * message reminders, CRM calls and follow-ups) and the optional dates of other modules. The calendar grid, free/busy,
 * booking links and Google / Microsoft sync all read sources through here, so a new source is one definition.
 */
@Injectable()
export class CalendarSourcesService {
    private readonly defs: CalendarSourceDefinition[];

    constructor(
        private readonly prisma: PrismaService,
        reminders: ReminderSources,
        dates: DateSources,
    ) {
        this.defs = [
            { key: 'events', label: 'Events', description: 'Events in your calendars and events you are invited to.', group: 'events', always_on: true, available: () => true, list: async () => [] },
            ...reminders.definitions(),
            ...dates.definitions(),
        ];
    }

    get(key: string) {
        return this.defs.find((d) => d.key === key) ?? null;
    }

    /** Keys a member may add to their calendar (calendar settings). */
    optionalKeys() {
        return this.defs.filter((d) => !d.always_on).map((d) => d.key);
    }

    /** Sources with Google / Microsoft sync support (besides calendar events, which the sync engine handles itself). */
    syncSources(): CalendarSourceSync[] {
        return this.defs.map((d) => d.sync).filter((s): s is CalendarSourceSync => !!s);
    }

    /** Push keys a connection may carry (CalendarConnection.push_sources): attended events + every syncable source. */
    pushKeys() {
        return ['attended_events', ...this.syncSources().flatMap((s) => s.push_keys)];
    }

    /** The member's calendar sources: always-on ones plus the optional ones they added and may still read. */
    async catalog(ctx: OrgContext) {
        const enabled = await this.enabledKeys(ctx);
        return { data: this.defs.filter((d) => d.available(ctx)).map((d) => ({
            key: d.key,
            label: d.label,
            description: d.description,
            group: d.group,
            always_on: d.always_on,
            enabled: d.always_on || enabled.includes(d.key),
            syncable: d.key === 'events' || d.key === 'reminders' || !!d.sync,
        })) };
    }

    async enabledKeys(ctx: OrgContext): Promise<string[]> {
        if (!ctx.membership_id) return [];
        const pref = await this.prisma.calendarPreference.findUnique({ where: { membership_id: ctx.membership_id }, select: { calendar_sources: true } });
        return pref?.calendar_sources ?? [];
    }

    /**
     * Items of the requested sources in [from, to) — default: every source on the caller's calendar. Events and standalone
     * reminders come from GET /calendar/events; this lists the other sources.
     */
    async items(ctx: OrgContext, query: CalendarItemsQuery) {
        const from = new Date(query.from);
        const to = new Date(query.to);
        if (!(to > from)) throw new BadRequestException({ message: '`to` must be after `from`', code: 'invalid_range' });
        if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) throw new BadRequestException({ message: `The range may span at most ${MAX_RANGE_DAYS} days`, code: 'range_too_large' });
        const enabled = await this.enabledKeys(ctx);
        const onCalendar = this.defs.filter((d) => d.available(ctx) && (d.always_on || enabled.includes(d.key)));
        const wanted = query.sources ? onCalendar.filter((d) => query.sources?.includes(d.key)) : onCalendar;
        const lists = await Promise.all(wanted.map((d) => d.list(ctx, from, to)));
        const data: CalendarItem[] = lists.flat().sort((a, b) => (a.starts_at ?? `${a.start_date}T00:00:00.000Z`).localeCompare(b.starts_at ?? `${b.start_date}T00:00:00.000Z`));
        return { data, sources: wanted.map((d) => d.key) };
    }

    /** Busy intervals from the reminders group for members (free/busy, suggestions, booking links). */
    async busy(organizationId: string, membershipIds: string[], from: Date, to: Date): Promise<SourceBusy[]> {
        if (!membershipIds.length) return [];
        const lists = await Promise.all(this.defs.filter((d) => d.busy).map((d) => (d.busy as NonNullable<CalendarSourceDefinition['busy']>)(organizationId, membershipIds, from, to)));
        return lists.flat();
    }
}
