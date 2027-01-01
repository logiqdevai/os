import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { ProjectsModule } from '@/modules/projects/projects.module';
import { TasksModule } from '@/modules/tasks/tasks.module';
import { PeopleModule } from '@/modules/people/people.module';
import { ComposioModule } from '@/integrations/composio/composio.module';
import { PublicBookingController } from './controllers/public-booking.controller';
import { CalendarFeedService } from './calendar-feed.service';
import { CalendarAccessService } from './calendar-access.service';
import { CalendarEventsService } from './calendar-events.service';
import { CalendarsService } from './calendars.service';
import { AvailabilityService } from './availability.service';
import { ResourcesService } from './resources.service';
import { BookingSlotsService } from './booking-slots.service';
import { BookingLinksService } from './booking-links.service';
import { PublicBookingService } from './public-booking.service';
import { CalendarRemindersService } from './calendar-reminders.service';
import { CalendarMcp } from './calendar.mcp';
import { CalendarSetupMcp } from './calendar-setup.mcp';
import { CalendarStarterData } from './calendar.starter-data';
import { CalendarTrash } from './calendar.trash';
import { CalendarSearch } from './calendar.search';
import { CalendarSourcesService } from './sources/calendar-sources.service';
import { ReminderSources } from './sources/reminder.sources';
import { DateSources } from './sources/date.sources';
import { GoogleCalendarAdapter } from './sync/providers/google-calendar.adapter';
import { MicrosoftCalendarAdapter } from './sync/providers/microsoft-calendar.adapter';
import { CalendarSyncQueue } from './sync/calendar-sync.queue';
import { CalendarSyncProcessor } from './sync/calendar-sync.processor';
import { CalendarSyncService } from './sync/calendar-sync.service';
import { CalendarConnectionsService } from './sync/calendar-connections.service';
import { CalendarConnectionsController } from './sync/calendar-connections.controller';
import { CalendarSyncMcp } from './sync/calendar-sync.mcp';
import { CalendarEventsController } from './controllers/calendar-events.controller';
import { CalendarsController } from './controllers/calendars.controller';
import { AvailabilityController } from './controllers/availability.controller';
import { ResourcesController } from './controllers/resources.controller';
import { BookingLinksController } from './controllers/booking-links.controller';
import { CalendarFeedController } from './controllers/calendar-feed.controller';
import { ComposioWebhooksController } from './sync/composio-webhooks.controller';

/**
 * 19 Calendar — events, calendars, availability, resources, booking links (+ public page), reminders, calendar sources
 * (reminders group + other modules' dates) and Google / Microsoft sync through Composio.
 */
@Module({
    // Tasks / People are imported read-only for the date sources (their scope helpers).
    imports: [NotificationsModule, ProjectsModule, TasksModule, PeopleModule, ComposioModule],
    controllers: [
        CalendarEventsController, CalendarsController, AvailabilityController, ResourcesController, BookingLinksController, PublicBookingController, CalendarFeedController,
        CalendarConnectionsController, ComposioWebhooksController,
    ],
    providers: [
        CalendarAccessService, CalendarEventsService, CalendarStarterData, CalendarTrash, CalendarSearch, CalendarsService, AvailabilityService, ResourcesService, BookingSlotsService,
        BookingLinksService, PublicBookingService, CalendarRemindersService, CalendarFeedService, CalendarMcp, CalendarSetupMcp,
        CalendarSourcesService, ReminderSources, DateSources,
        GoogleCalendarAdapter, MicrosoftCalendarAdapter, CalendarSyncQueue, CalendarSyncService, CalendarSyncProcessor, CalendarConnectionsService, CalendarSyncMcp,
    ],
    exports: [CalendarEventsService, CalendarAccessService, AvailabilityService],
})
export class CalendarModule { }
