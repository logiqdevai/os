import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CalendarsService } from './calendars.service';
import { CalendarFeedService } from './calendar-feed.service';
import { ResourcesService } from './resources.service';
import { BookingLinksService } from './booking-links.service';
import { CALENDAR_READ_ANY } from './calendar.constants';
import { CalendarListQuerySchema, CreateCalendarSchema, CreateEventTypeSchema, ShareCalendarSchema, UpdateCalendarSchema, UpdateEventTypeSchema } from './dto/calendar.dto';
import { CreateResourceSchema, ResourceQuerySchema, UpdateResourceSchema } from './dto/availability.dto';
import { BookingLinkQuerySchema, CreateBookingLinkSchema, UpdateBookingLinkSchema } from './dto/booking.dto';
import { CalendarRangeSchema } from './dto/calendar-range-query.schema';

const M = ModuleKey.CALENDAR;
/** Same keys as REST `@RequireAnyPermission(...CALENDAR_READ_ANY)`. */
const READ = 'calendar.events.read_own';
const READ_OTHERS = CALENDAR_READ_ANY.filter((k) => k !== READ);
/** Calendars: PERSONAL ones need calendar.events.create, the other kinds calendar.calendars.manage (checked in the service). */
const CAL_WRITE = { permission: 'calendar.calendars.manage', any_permissions: ['calendar.events.create'], module: M, resource_type: 'calendar' };
const id = z.object({ id: z.string().uuid() });
const decision = z.object({
    id: z.string().uuid().describe('Resource ID.'),
    event_id: z.string().uuid().describe('ID of the event that requested the resource.'),
    reason: z.string().max(1000).optional().describe('Decision note.'),
});

/** MCP adapter for 19 §2, §4, §6 — calendars, event types, rooms and equipment, booking links; same service methods as REST. */
@Injectable()
export class CalendarSetupMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly calendars: CalendarsService,
        private readonly feed: CalendarFeedService,
        private readonly resources: ResourcesService,
        private readonly links: BookingLinksService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            // Calendars
            {
                name: 'calendar_calendars_list',
                description: 'Calendars I can reach with my role on each (owner, share role, subscribed). Optional kind, search, archived=true for archived ones.',
                permission: READ, any_permissions: READ_OTHERS, module: M, resource_type: 'calendar',
                input: CalendarListQuerySchema,
                handler: (ctx, args) => this.calendars.list(ctx, args),
            },
            {
                name: 'calendar_calendars_get',
                description: 'One calendar with its owner, shares (who and at which role) and iCal link status.',
                permission: READ, any_permissions: READ_OTHERS, module: M, resource_type: 'calendar',
                input: id,
                handler: (ctx, args) => this.calendars.findOne(ctx, args.id),
            },
            {
                ...CAL_WRITE,
                name: 'calendar_calendars_create',
                description: 'Create a calendar: kind (PERSONAL, TEAM, PROJECT, CUSTOMER, BRANCH, ORGANIZATION; team_id / project_id / company_id / branch_id as the kind needs), name, color, timezone, default_visibility, free_busy_only.',
                input: CreateCalendarSchema,
                handler: (ctx, args) => this.calendars.create(ctx, args),
            },
            {
                ...CAL_WRITE,
                name: 'calendar_calendars_update',
                description: 'Update a calendar I manage; send only the fields to change. The kind cannot change.',
                input: UpdateCalendarSchema,
                handler: (ctx, { id, ...dto }) => this.calendars.update(ctx, id, dto),
            },
            {
                ...CAL_WRITE,
                name: 'calendar_calendars_archive',
                description: 'Archive a calendar I manage; its events stay but it leaves calendar views. Restore with calendar_calendars_restore.',
                input: id,
                handler: (ctx, args) => this.calendars.archive(ctx, args.id, true),
            },
            {
                ...CAL_WRITE,
                name: 'calendar_calendars_restore',
                description: 'Restore an archived calendar.',
                input: id,
                handler: (ctx, args) => this.calendars.archive(ctx, args.id, false),
            },
            {
                ...CAL_WRITE, sensitive: true,
                name: 'calendar_calendars_share',
                description: 'Share a calendar with exactly one member (membership_id) or team (team_id) at role FREE_BUSY, READ, WRITE or MANAGE, optionally until expires_at. Sharing again updates the role.',
                input: ShareCalendarSchema,
                handler: (ctx, { id, ...dto }) => this.calendars.share(ctx, id, dto),
            },
            {
                ...CAL_WRITE, sensitive: true,
                name: 'calendar_calendars_unshare',
                description: 'Remove a share from a calendar (share_id as listed by calendar_calendars_get).',
                input: z.object({ id: z.string().uuid(), share_id: z.string().uuid() }),
                handler: (ctx, args) => this.calendars.unshare(ctx, args.id, args.share_id),
            },
            {
                ...CAL_WRITE, sensitive: true,
                name: 'calendar_calendars_feed_revoke',
                description: 'Turn off the iCal subscription link of a calendar; subscribers stop receiving updates. Turning the link on is done in the app.',
                input: id,
                handler: (ctx, args) => this.feed.revoke(ctx, args.id),
            },
            // Event types
            {
                name: 'calendar_event_types_list',
                description: 'Event types (meeting, call, booking …) with their default duration, visibility, busy flag and reminders. archived=true also lists archived ones.',
                permission: READ, any_permissions: READ_OTHERS, module: M, resource_type: 'calendar_event_type',
                input: z.object({ archived: z.boolean().optional() }),
                handler: (ctx, args) => this.calendars.listEventTypes(ctx, args.archived === true),
            },
            {
                name: 'calendar_event_types_create',
                description: 'Create an event type: name, optional slug, color, default_duration_minutes, default_visibility, shows_as_busy, is_customer_facing, default_reminders.',
                permission: 'calendar.event_types.manage', module: M, resource_type: 'calendar_event_type',
                input: CreateEventTypeSchema,
                handler: (ctx, args) => this.calendars.createEventType(ctx, args),
            },
            {
                name: 'calendar_event_types_update',
                description: 'Update an event type; send only the fields to change.',
                permission: 'calendar.event_types.manage', module: M, resource_type: 'calendar_event_type',
                input: UpdateEventTypeSchema,
                handler: (ctx, { id, ...dto }) => this.calendars.updateEventType(ctx, id, dto),
            },
            {
                name: 'calendar_event_types_archive',
                description: 'Archive an event type so it is no longer offered for new events; existing events keep it.',
                permission: 'calendar.event_types.manage', module: M, resource_type: 'calendar_event_type',
                input: id,
                handler: (ctx, args) => this.calendars.archiveEventType(ctx, args.id),
            },
            {
                name: 'calendar_event_types_restore',
                description: 'Restore an archived event type.',
                permission: 'calendar.event_types.manage', module: M, resource_type: 'calendar_event_type',
                input: id,
                handler: (ctx, args) => this.calendars.restoreEventType(ctx, args.id),
            },
            // Rooms and equipment
            {
                name: 'calendar_resources_list',
                description: 'Bookable rooms, equipment and vehicles. Optional kind, search (name or location), archived=true for archived ones.',
                permission: READ, any_permissions: READ_OTHERS, module: M, resource_type: 'calendar_resource',
                input: ResourceQuerySchema,
                handler: (ctx, args) => this.resources.list(ctx, args),
            },
            {
                name: 'calendar_resources_schedule_read',
                description: 'A resource and its approved and requested bookings between from and to (ISO), recurring events expanded.',
                permission: READ, any_permissions: READ_OTHERS, module: M, resource_type: 'calendar_resource',
                input: CalendarRangeSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.resources.schedule(ctx, args.id, args.from, args.to),
            },
            {
                name: 'calendar_resources_create',
                description: 'Create a bookable resource: name, kind (default ROOM), code, capacity, location, color, branch_id; requires_approval makes bookings start as requests.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource',
                input: CreateResourceSchema,
                handler: (ctx, args) => this.resources.create(ctx, args),
            },
            {
                name: 'calendar_resources_update',
                description: 'Update a resource; send only the fields to change.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource',
                input: UpdateResourceSchema,
                handler: (ctx, { id, ...dto }) => this.resources.update(ctx, id, dto),
            },
            {
                name: 'calendar_resources_archive',
                description: 'Archive a resource so it is no longer offered for booking; existing bookings stay. Restore with calendar_resources_restore.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource',
                input: id,
                handler: (ctx, args) => this.resources.archive(ctx, args.id, true),
            },
            {
                name: 'calendar_resources_restore',
                description: 'Restore an archived resource.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource',
                input: id,
                handler: (ctx, args) => this.resources.archive(ctx, args.id, false),
            },
            {
                name: 'calendar_resource_requests_list',
                description: 'Bookings of resources that need approval and wait for a decision. Decide with calendar_resource_requests_approve or calendar_resource_requests_decline.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource',
                input: z.object({}),
                handler: (ctx) => this.resources.requests(ctx),
            },
            {
                name: 'calendar_resource_requests_approve',
                description: 'Approve the booking of a resource on an event (id = resource, event_id = event); fails with resource_conflict when it clashes. The organizer is notified.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource', sensitive: true,
                input: decision,
                handler: (ctx, args) => this.resources.decide(ctx, args.event_id, args.id, true, args.reason),
            },
            {
                name: 'calendar_resource_requests_decline',
                description: 'Decline the booking of a resource on an event (id = resource, event_id = event). The organizer is notified.',
                permission: 'calendar.resources.manage', module: M, resource_type: 'calendar_resource', sensitive: true,
                input: decision,
                handler: (ctx, args) => this.resources.decide(ctx, args.event_id, args.id, false, args.reason),
            },
            // Booking links
            {
                name: 'calendar_booking_links_list',
                description: 'Booking links with hosts, event type, public_path, upcoming bookings and 30-day stats. Archived links only with status. Optional audience, search, sort, page.',
                permission: 'calendar.booking_links.manage', module: M, resource_type: 'booking_link',
                input: BookingLinkQuerySchema,
                handler: (ctx, args) => this.links.list(ctx, args),
            },
            {
                name: 'calendar_booking_links_get',
                description: 'One booking link with hosts, settings, questions, public_path and daily stats for the last 30 days.',
                permission: 'calendar.booking_links.manage', module: M, resource_type: 'booking_link',
                input: id,
                handler: (ctx, args) => this.links.findOne(ctx, args.id),
            },
            {
                name: 'calendar_booking_links_slots_preview',
                description: 'Slots the public booking page of a link would offer between from and to (ISO, cut to 62 days), each with the free host_ids.',
                permission: 'calendar.booking_links.manage', module: M, resource_type: 'booking_link',
                input: CalendarRangeSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, args) => this.links.previewSlots(ctx, args.id, new Date(args.from), new Date(args.to)),
            },
            {
                name: 'calendar_booking_links_create',
                description: 'Create a booking link: slug, name, hosts (1-20), host_assignment, duration, buffers, notice, booking window, daily limit, questions, requires_confirmation. Status ACTIVE by default (takes public bookings).',
                permission: 'calendar.booking_links.manage', module: M, resource_type: 'booking_link',
                input: CreateBookingLinkSchema,
                handler: (ctx, args) => this.links.create(ctx, args),
            },
            {
                name: 'calendar_booking_links_update',
                description: 'Update a booking link; hosts, when sent, replaces the list. status PAUSED stops new bookings, ARCHIVED retires the link.',
                permission: 'calendar.booking_links.manage', module: M, resource_type: 'booking_link',
                input: UpdateBookingLinkSchema,
                handler: (ctx, { id, ...dto }) => this.links.update(ctx, id, dto),
            },
        ]);
    }
}
