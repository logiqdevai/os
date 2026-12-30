import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SearchRegistry } from '@/shared/search/search.registry';
import { CalendarAccessService, atLeast } from './calendar-access.service';

/**
 * Calendar events in the global search (shared/search): title, description and location. Events I organize, and events
 * on calendars I can read (free/busy access is not enough); private events of others are left out.
 */
@Injectable()
export class CalendarSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly access: CalendarAccessService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'calendar_event', module: ModuleKey.CALENDAR, label: 'Event', plural: 'Events', permissions: ['calendar.events.read', 'calendar.events.read_own'],
            delegate: (db) => db.calendarEvent,
            where: { deleted_at: null, cancelled_at: null },
            fields: ['title', 'description', 'location'],
            select: { title: true, description: true, location: true, starts_at: true, all_day: true },
            display: (r) => ({ title: r.title || 'Event', subtitle: [new Date(r.starts_at).toISOString().slice(0, r.all_day ? 10 : 16).replace('T', ' '), r.location].filter(Boolean).join(' · ') }),
            snippet_fields: ['description'],
            scope: (ctx) => this.scope(ctx),
            order_by: { starts_at: 'desc' },
            route: (r) => `/calendar/events/${r.id}`,
        });
    }

    private async scope(ctx: OrgContext): Promise<Prisma.CalendarEventWhereInput | null> {
        const or: Prisma.CalendarEventWhereInput[] = [];
        if (ctx.membership_id) or.push({ organizer_membership_id: ctx.membership_id });
        if (ctx.can('calendar.events.read')) {
            const readable = [...(await this.access.accessibleCalendars(ctx)).values()].filter((a) => atLeast(a.role, 'READ')).map((a) => a.calendar.id);
            if (readable.length) or.push({ calendar_id: { in: readable }, visibility: { not: 'PRIVATE' } });
        }
        return or.length ? { OR: or } : null;
    }
}
