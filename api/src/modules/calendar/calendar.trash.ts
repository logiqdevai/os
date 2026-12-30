import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { CalendarAccessService, atLeast } from './calendar-access.service';
import { isValidZone } from './utils/availability.utils';

const when = (r: { starts_at?: Date | null; all_day?: boolean; timezone?: string | null }) => {
    if (!r.starts_at) return null;
    const timeZone = isValidZone(r.timezone) ? (r.timezone as string) : 'UTC';
    return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', ...(r.all_day ? {} : { timeStyle: 'short' }), timeZone }).format(r.starts_at);
};

/**
 * Calendar events in the Calendar trash (shared/trash). Deleting an event moves it to the trash; a series takes its
 * edited occurrences with it (same `deleted_at`) and they come back together. Copies in connected Google / Microsoft
 * calendars are removed by the next sync while the event is in the trash and pushed again after a restore (the sync
 * compares what each remote calendar should hold with its mappings). The daily clean-up or "Delete forever" deletes the
 * row (attendees, reminders, resources, links and edited occurrences cascade; a booking keeps existing without event).
 */
@Injectable()
export class CalendarTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly access: CalendarAccessService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'calendar_event', module: ModuleKey.CALENDAR, entity_type: RecordEntityType.CALENDAR_EVENT, event_prefix: 'calendar.event', label: 'Event', plural: 'Events',
            permissions: ['calendar.events.delete_own', 'calendar.events.manage'],
            delegate: (db) => db.calendarEvent,
            select: { title: true, starts_at: true, all_day: true, timezone: true, recurrence_rule: true, recurring_event_id: true },
            display: (r) => ({ title: r.title, subtitle: [when(r as Parameters<typeof when>[0]), r.recurrence_rule ? 'repeating' : r.recurring_event_id ? 'one occurrence' : null].filter(Boolean).join(' · ') || null }),
            search: ['title', 'location', 'description'],
            scope: (ctx) => this.scope(ctx),
            route: (id) => `/calendar/events/${id}`,
            assertRestorable: async (_ctx, row) => {
                if (!row.recurring_event_id) return;
                const series = await this.prisma.calendarEvent.findFirst({ where: { id: row.recurring_event_id, deleted_at: { not: null } }, select: { id: true } });
                if (series) throw new ConflictException({ message: 'This occurrence belongs to a series that is in the trash — restore the series', code: 'calendar_series_in_trash' });
            },
            custom: { restore: (ctx, id) => this.restore(ctx, id) },
            // deleteMany: edited occurrences of a purged series are already gone with it (cascade).
            purge: async (_ctx, row, db) => { await db.calendarEvent.deleteMany({ where: { id: row.id } }); },
        });
    }

    /**
     * Trashed events the caller could have deleted (same rules as CalendarEventsService.canDelete): own events and events
     * on calendars they manage (delete_own), events on calendars they can write to (manage). Edited occurrences of a
     * trashed series are listed under the series.
     */
    private async scope(ctx: OrgContext): Promise<Prisma.CalendarEventWhereInput | null> {
        const or: Prisma.CalendarEventWhereInput[] = [];
        const calendars = [...(await this.access.accessibleCalendars(ctx, { includeArchived: true })).values()];
        const on = (min: 'MANAGE' | 'WRITE') => calendars.filter((a) => atLeast(a.role, min)).map((a) => a.calendar.id);
        if (ctx.can('calendar.events.delete_own')) {
            if (ctx.membership_id) or.push({ organizer_membership_id: ctx.membership_id });
            const managed = on('MANAGE');
            if (managed.length) or.push({ calendar_id: { in: managed } });
        }
        if (ctx.can('calendar.events.manage')) {
            const writable = on('WRITE');
            if (writable.length) or.push({ calendar_id: { in: writable } });
        }
        if (!or.length) return null;
        return { AND: [{ OR: or }, { OR: [{ recurring_event_id: null }, { recurring_event: { deleted_at: null } }] }] };
    }

    /** Restore the event and the edited occurrences that went to the trash with it. */
    private async restore(ctx: OrgContext, id: string) {
        const e = await this.prisma.calendarEvent.findFirstOrThrow({ where: { id, organization_id: ctx.organization_id, deleted_at: { not: null } }, select: { title: true, deleted_at: true } });
        await this.prisma.$transaction(async (tx) => {
            await tx.calendarEvent.updateMany({ where: { recurring_event_id: id, deleted_at: e.deleted_at }, data: { deleted_at: null, deleted_by_membership_id: null } });
            await tx.calendarEvent.update({ where: { id }, data: { deleted_at: null, deleted_by_membership_id: null } });
            await this.audit.record(ctx, 'calendar_event.restored_from_trash', { resource_type: 'calendar_event', resource_id: id, metadata: { title: e.title } }, tx);
        });
        // Also re-queues the sync of the calendars that hold the event (calendar-sync listens to calendar.event.*).
        this.events.publish(ctx, {
            event_key: 'calendar.event.restored_from_trash', module: ModuleKey.CALENDAR, entity_type: RecordEntityType.CALENDAR_EVENT, entity_id: id,
            payload: { title: e.title, link: `/calendar/events/${id}` },
            activity: { summary: `restored event ${e.title} from the trash`, entity_label: e.title },
        });
        return { id, restored: true };
    }
}
