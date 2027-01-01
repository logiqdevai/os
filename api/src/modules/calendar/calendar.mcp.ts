import { Injectable, OnModuleInit } from '@nestjs/common';
import { CalendarAttendeeResponse, ConferencingProvider, ModuleKey } from 'generated/prisma';
import { CalendarSyncService } from './sync/calendar-sync.service';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CalendarEventsService } from './calendar-events.service';
import { AvailabilityService } from './availability.service';
import { BookingLinksService } from './booking-links.service';
import { CalendarEventQuerySchema, CreateCalendarEventSchema, UpdateOccurrenceSchema } from './dto/calendar-event.dto';
import { CreateAvailabilityScheduleSchema, FreeBusyQuerySchema, SuggestQuerySchema, UpdateAvailabilityScheduleSchema } from './dto/availability.dto';
import { PeopleQuerySchema, UpdateCalendarPreferenceSchema } from './dto/calendar.dto';
import { CalendarsService } from './calendars.service';
import { BookingQuerySchema } from './dto/booking.dto';
import { CalendarItemsQuerySchema } from './dto/calendar-sources.dto';
import { CalendarSourcesService } from './sources/calendar-sources.service';

/** MCP adapter for 19 — same service methods and validation as REST; the organization comes from the credential. */
@Injectable()
export class CalendarMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly events: CalendarEventsService,
        private readonly availability: AvailabilityService,
        private readonly links: BookingLinksService,
        private readonly sources: CalendarSourcesService,
        private readonly sync: CalendarSyncService,
        private readonly calendars: CalendarsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.CALENDAR;
        this.registry.registerMany([
            {
                name: 'calendar_events_read',
                description: 'List my calendar events between from and to (ISO); recurring series are expanded. Optional calendar_ids, project_id, search.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_event',
                input: CalendarEventQuerySchema,
                handler: (ctx, args) => this.events.list(ctx, args),
            },
            {
                name: 'calendar_events_get',
                description: 'Get one calendar event with attendees and reminders.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_event',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.events.findOne(ctx, args.id),
            },
            {
                name: 'calendar_events_create',
                description: 'Create a calendar event (attendees by membership_id or email are invited).',
                permission: 'calendar.events.create', module: M, resource_type: 'calendar_event',
                input: CreateCalendarEventSchema,
                handler: async (ctx, args) => {
                    const saved = await this.events.create(ctx, args);
                    if (args.conferencing && !('meeting_url' in saved && saved.meeting_url)) await this.sync.createMeetingLink(ctx, saved.id, args.conferencing as ConferencingProvider);
                    return args.conferencing ? this.events.findOne(ctx, saved.id) : saved;
                },
            },
            {
                name: 'calendar_events_update',
                description: 'Update a calendar event I organize or can edit.',
                permission: 'calendar.events.update_own', any_permissions: ['calendar.events.manage'], module: M, resource_type: 'calendar_event',
                input: CreateCalendarEventSchema.omit({ for_membership_id: true }).partial().extend({ id: z.string().uuid() }),
                handler: async (ctx, { id, ...dto }) => {
                    const saved = await this.events.update(ctx, id, dto);
                    if (dto.conferencing && !('meeting_url' in saved && saved.meeting_url)) await this.sync.createMeetingLink(ctx, id, dto.conferencing as ConferencingProvider);
                    return dto.conferencing ? this.events.findOne(ctx, id) : saved;
                },
            },
            {
                name: 'calendar_events_update_occurrence',
                description: 'Change one occurrence of a recurring event (occurrence_start = its start as listed); the rest of the series stays as is.',
                permission: 'calendar.events.update_own', any_permissions: ['calendar.events.manage'], module: M, resource_type: 'calendar_event',
                input: UpdateOccurrenceSchema,
                handler: (ctx, { id, ...dto }) => this.events.editOccurrence(ctx, id, dto),
            },
            {
                name: 'calendar_events_respond',
                description: 'Answer an invitation: ACCEPTED, TENTATIVE or DECLINED.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_event',
                input: z.object({ id: z.string().uuid(), response: z.enum([CalendarAttendeeResponse.ACCEPTED, CalendarAttendeeResponse.TENTATIVE, CalendarAttendeeResponse.DECLINED]), comment: z.string().max(1000).optional() }),
                handler: (ctx, { id, ...dto }) => this.events.respond(ctx, id, dto),
            },
            {
                name: 'calendar_events_cancel',
                description: 'Cancel an event (or one occurrence of a series); attendees are notified. remove_from_provider false (whole event) keeps the copies in connected Google / Microsoft calendars, no longer synced.',
                permission: 'calendar.events.update_own', any_permissions: ['calendar.events.manage'], module: M, resource_type: 'calendar_event', sensitive: true,
                input: z.object({ id: z.string().uuid(), reason: z.string().max(1000).optional(), occurrence_start: z.string().datetime({ offset: true }).optional(), remove_from_provider: z.boolean().optional() }),
                handler: (ctx, { id, ...dto }) => this.events.cancel(ctx, id, dto),
            },
            {
                name: 'calendar_items_read',
                description: 'Items on my calendar besides events, between from and to (ISO): reminders (message reminders, CRM calls and follow-ups) and the dates I added from other apps (milestones, task due dates, leave, holidays, tickets, contracts, invoices, bills …). Optional sources=key,key (see calendar_sources_read).',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_item',
                input: CalendarItemsQuerySchema,
                handler: (ctx, args) => this.sources.items(ctx, args),
            },
            {
                name: 'calendar_sources_read',
                description: 'The sources of my calendar: events and reminders (always on) and the optional dates from other apps I can add, with whether each is on.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_item',
                input: z.object({}),
                handler: (ctx) => this.sources.catalog(ctx),
            },
            {
                name: 'calendar_availability_read',
                description: 'Free/busy of members (membership_ids, from, to): working hours and busy blocks.',
                permission: 'calendar.availability.read', module: M, resource_type: 'calendar_availability',
                input: FreeBusyQuerySchema,
                handler: (ctx, args) => this.availability.freeBusy(ctx, args),
            },
            {
                name: 'calendar_availability_suggest',
                description: 'Suggest common free slots for members (membership_ids, from, to, duration minutes).',
                permission: 'calendar.availability.read', module: M, resource_type: 'calendar_availability',
                input: SuggestQuerySchema,
                handler: (ctx, args) => this.availability.suggest(ctx, args),
            },
            {
                name: 'calendar_bookings_read',
                description: 'List bookings made through booking links (status, link, upcoming).',
                permission: 'calendar.bookings.read', any_permissions: ['calendar.events.read_own'], module: M, resource_type: 'calendar_booking',
                input: BookingQuerySchema,
                handler: (ctx, args) => this.links.listBookings(ctx, args),
            },
            {
                name: 'calendar_bookings_manage',
                description: 'Confirm, cancel, mark no-show or complete a booking.',
                permission: 'calendar.bookings.manage', any_permissions: ['calendar.events.update_own'], module: M, resource_type: 'calendar_booking', sensitive: true,
                input: z.object({ id: z.string().uuid(), action: z.enum(['confirm', 'cancel', 'no_show', 'complete']), reason: z.string().max(1000).optional() }),
                handler: (ctx, args) => this.links.act(ctx, args.id, args.action, args.reason),
            },
            {
                name: 'calendar_events_delete',
                description: 'Move an event (a series with its edited occurrences) to the Calendar trash; restore it with calendar_trash_restore. remove_from_provider false keeps the copies in connected Google / Microsoft calendars, no longer synced (default true). Use calendar_events_cancel to keep it on the calendar as cancelled.',
                permission: 'calendar.events.delete_own', any_permissions: ['calendar.events.manage'], module: M, resource_type: 'calendar_event', sensitive: true,
                input: z.object({ id: z.string().uuid(), remove_from_provider: z.boolean().optional() }),
                handler: (ctx, { id, remove_from_provider }) => this.events.remove(ctx, id, remove_from_provider !== false),
            },
            {
                name: 'calendar_bookings_get',
                description: "Get one booking with the invitee's details and answers, the booking link and its questions, the host and the calendar event. Hosts see their own bookings; others need calendar.bookings.read.",
                permission: 'calendar.bookings.read', any_permissions: ['calendar.events.read_own'], module: M, resource_type: 'calendar_booking',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, { id }) => this.links.findBooking(ctx, id),
            },
            {
                name: 'calendar_conferencing_read',
                description: 'Whether I can request a Google Meet or Microsoft Teams link (conferencing on calendar_events_create): { google_meet, microsoft_teams }.',
                permission: 'calendar.events.create', module: M, resource_type: 'calendar_connection',
                input: z.object({}),
                handler: (ctx) => this.sync.conferencingOptions(ctx),
            },
            {
                name: 'calendar_people_list',
                description: 'Active members to invite, host or share with (membership ID, name, email, job title). Optional search, team_id, limit (default 50, max 100).',
                permission: 'calendar.availability.read', any_permissions: ['calendar.events.create'], module: M, resource_type: 'membership',
                input: PeopleQuerySchema,
                handler: (ctx, args) => this.calendars.people(ctx, args),
            },
            {
                name: 'calendar_teams_list',
                description: "The organization's active teams ({ id, name }): share targets, or a team_id filter for calendar_people_list.",
                permission: 'calendar.availability.read', any_permissions: ['calendar.events.create'], module: M, resource_type: 'team',
                input: z.object({}),
                handler: (ctx) => this.calendars.teams(ctx),
            },
            {
                name: 'calendar_preferences_get',
                description: 'My calendar preferences with defaults filled in: default calendar, time zone (and effective_timezone), view, week start, default duration and reminders, overlay calendars, added calendar sources, availability schedule.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_preference',
                input: z.object({}),
                handler: (ctx) => this.calendars.getPreferences(ctx),
            },
            {
                name: 'calendar_preferences_update',
                description: 'Save my calendar preferences; send only the fields to change, null clears a nullable field. calendar_sources keys come from calendar_sources_read.',
                permission: 'calendar.events.read_own', any_permissions: ['calendar.events.read'], module: M, resource_type: 'calendar_preference',
                input: UpdateCalendarPreferenceSchema,
                handler: (ctx, args) => this.calendars.updatePreferences(ctx, args),
            },
            {
                name: 'calendar_availability_schedules_list',
                description: 'My availability schedules (working hours for free/busy, suggestions and booking links) with weekly windows and date overrides, default first.',
                permission: 'calendar.availability.read', module: M, resource_type: 'calendar_availability',
                input: z.object({}),
                handler: (ctx) => this.availability.listSchedules(ctx),
            },
            {
                name: 'calendar_availability_schedules_create',
                description: 'Create an availability schedule: name, IANA timezone, weekly rules (weekday 0-6, HH:MM start/end) and optional date overrides. The first schedule becomes the default.',
                permission: 'calendar.availability.manage', module: M, resource_type: 'calendar_availability',
                input: CreateAvailabilityScheduleSchema,
                handler: (ctx, args) => this.availability.createSchedule(ctx, args),
            },
            {
                name: 'calendar_availability_schedules_update',
                description: 'Update one of my availability schedules; rules and overrides, when sent, replace the existing lists.',
                permission: 'calendar.availability.manage', module: M, resource_type: 'calendar_availability',
                input: UpdateAvailabilityScheduleSchema,
                handler: (ctx, { id, ...dto }) => this.availability.updateSchedule(ctx, id, dto),
            },
            {
                name: 'calendar_availability_schedules_archive',
                description: 'Archive one of my availability schedules; links and preferences that used it fall back to my default schedule.',
                permission: 'calendar.availability.manage', module: M, resource_type: 'calendar_availability',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, { id }) => this.availability.removeSchedule(ctx, id),
            },
        ]);
    }
}
