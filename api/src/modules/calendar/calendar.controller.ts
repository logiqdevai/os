import { BadRequestException, Body, Controller, Delete, Get, Header, Ip, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ConferencingProvider } from 'generated/prisma';
import { CalendarEventsService } from './calendar-events.service';
import { CalendarSyncService } from './sync/calendar-sync.service';
import { CalendarsService } from './calendars.service';
import { AvailabilityService } from './availability.service';
import { ResourcesService } from './resources.service';
import { BookingLinksService } from './booking-links.service';
import { PublicBookingService } from './public-booking.service';
import { CalendarFeedService } from './calendar-feed.service';
import { CalendarSourcesService } from './sources/calendar-sources.service';
import { CalendarItemsQuery, CalendarItemsQuerySchema } from './dto/calendar-sources.dto';
import { CalendarEventQuery, CalendarEventQuerySchema, CancelCalendarEventDto, CreateCalendarEventDto, RespondCalendarEventDto, UpdateCalendarEventDto, UpdateOccurrenceDto } from './dto/calendar-event.dto';
import {
    CalendarListQuery, CalendarListQuerySchema, CreateCalendarDto, CreateEventTypeDto, PeopleQuery, PeopleQuerySchema, ShareCalendarDto, UpdateCalendarDto, UpdateCalendarPreferenceDto, UpdateEventTypeDto,
} from './dto/calendar.dto';
import {
    CreateAvailabilityScheduleDto, CreateResourceDto, FreeBusyQuery, FreeBusyQuerySchema, ResourceQuery, ResourceQuerySchema, SuggestQuery, SuggestQuerySchema, UpdateAvailabilityScheduleDto, UpdateResourceDto,
} from './dto/availability.dto';
import { BookingActionDto, BookingLinkQuery, BookingLinkQuerySchema, BookingQuery, BookingQuerySchema, CreateBookingLinkDto, PublicBookingDto, PublicSlotsQuery, PublicSlotsQuerySchema, UpdateBookingLinkDto } from './dto/booking.dto';

const READ = ['calendar.events.read', 'calendar.events.read_own'];
const RangeSchema = z.object({
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset), inclusive.', example: '2027-01-04T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset), exclusive.', example: '2027-01-11T00:00:00Z' }),
});
const EVENT_ID = { name: 'id', description: 'ID of the calendar event (UUID). For an occurrence of a series, the ID of the series.' };
const CALENDAR_ID = { name: 'id', description: 'ID of the calendar (UUID).' };
const EVENT_TYPE_ID = { name: 'id', description: 'ID of the event type (UUID).' };
const SCHEDULE_ID = { name: 'id', description: 'ID of one of your availability schedules (UUID).' };
const RESOURCE_ID = { name: 'id', description: 'ID of the room or equipment (UUID).' };
const BOOKING_LINK_ID = { name: 'id', description: 'ID of the booking link (UUID).' };
const BOOKING_ID = { name: 'id', description: 'ID of the booking (UUID).' };
type Range = z.infer<typeof RangeSchema>;

/** 19 — events (range listing with recurrence expansion, CRUD, RSVP, cancel). */
@ApiTags('Calendar · Events')
@ApiBearerAuth()
@Controller('calendar/events')
@UseGuards(JwtGuard, PermissionsGuard)
export class CalendarEventsController {
    constructor(
        private readonly events: CalendarEventsService,
        private readonly sync: CalendarSyncService,
    ) { }

    /** A requested Meet / Teams link is created right away through the organizer's connected calendar (19 §3, §7). */
    private async withMeeting<T extends { id: string; meeting_url?: string | null }>(ctx: OrgContext, saved: T, conferencing: string | null | undefined): Promise<T> {
        if (!conferencing || saved.meeting_url) return saved;
        await this.sync.createMeetingLink(ctx, saved.id, conferencing as ConferencingProvider);
        return (await this.events.findOne(ctx, saved.id)) as unknown as T;
    }

    @Get()
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List events in a range',
        description: [
            'Returns the event occurrences that overlap `[from, to)`, with recurring series expanded into one item per occurrence, plus `calendars`: every calendar you can reach with your `role` on it.',
            '',
            'Without `calendar_ids` the list covers your subscribed calendars plus events you organize or attend anywhere. With `calendar_ids` only those calendars are read; `mine=true` keeps only events you organize or attend. Filter further by `event_type_id`, `project_id` or `search`; cancelled events are left out unless `include_cancelled=true`.',
            '',
            'Private events of other people, and events on calendars you only see as free/busy, come back masked as "Busy" with no details. The range may span at most 120 days (`400` `range_too_large`; `400` `invalid_range` when `to` is not after `from`) and at most 2000 events are read.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CalendarEventQuerySchema)) query: CalendarEventQuery) {
        return this.events.list(ctx, query);
    }

    @Get(':id')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Get an event',
        description: [
            'Returns one event with its organizer, event type, reminders, booked rooms and equipment, linked records, recurrence rule and a readable `recurrence`, plus `can_edit` and `can_delete`. Other attendees and their responses are listed to the organizer, or to everyone when `guests_can_see_guests` is on.',
            '',
            'When the event is private to someone else, or its calendar is shared with you as free/busy only, the event comes back with `masked: true`, the title "Busy" and times only. Answers `404` `calendar_event_not_found` when the event does not exist in your organization or you cannot reach its calendar.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.events.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('calendar.events.create')
    @ApiOperation({
        summary: 'Create an event',
        description: [
            'Creates an event on `calendar_id`, on a colleague\'s personal calendar via `for_membership_id`, or on your personal calendar by default. An empty title saves as "(No title)". Reminders default to the event type\'s, else 10 minutes before.',
            '',
            "Member attendees are invited and notified; external guests are stored by email. Rooms and equipment in `resource_ids` are booked: resources that need approval start as requested, and a clash answers `409` `resource_conflict`. With `conferencing`, a Google Meet or Teams link is created right away through the organizer's connected calendar (`400` `conference_unavailable` when none can create it).",
            '',
            'Errors: `400` `end_before_start`, `403` `calendar_read_only`, `404` `attendee_not_found`, `event_type_not_found`, `project_not_found`, `company_not_found`, `lead_not_found` or `contact_not_found`. Audited as `calendar_event.created`; emits `calendar.event_created`.',
        ].join('\n'),
    })
    async create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCalendarEventDto) {
        return this.withMeeting(ctx, await this.events.create(ctx, dto), dto.conferencing);
    }

    @Patch(':id')
    @RequireAnyPermission('calendar.events.update_own', 'calendar.events.manage')
    @ApiOperation({
        summary: 'Update an event',
        description: [
            'Updates an event; for a recurring event the change applies to the whole series. Send only the fields to change. Use the occurrences endpoint to change a single occurrence.',
            '',
            'Changing the start or the recurrence rule of a series removes its edited occurrences. Resources are re-checked for the new times (`409` `resource_conflict`). Sending `conferencing` creates a Meet or Teams link when the event has none yet.',
            '',
            'Errors: `403` `calendar_event_not_editable` when you are neither the organizer nor allowed to edit the calendar, `409` `calendar_event_cancelled`, `400` `occurrence_cannot_repeat` for an edited occurrence, `400` `end_before_start`, `404` `calendar_event_not_found`. Audited as `calendar_event.updated`; emits `calendar.event_updated`, and newly added member attendees are invited.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    async update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCalendarEventDto) {
        return this.withMeeting(ctx, await this.events.update(ctx, id, dto), dto.conferencing);
    }

    @Post(':id/occurrences')
    @RequireAnyPermission('calendar.events.update_own', 'calendar.events.manage')
    @ApiOperation({
        summary: 'Edit one occurrence of a series',
        description: [
            'Changes a single occurrence of a recurring event, identified by `occurrence_start` (the start returned by the events list). The occurrence becomes its own event linked to the series, and the series skips that date. Returns the new occurrence event.',
            '',
            'Takes the same fields as an update, except the recurrence and the calendar. Editing an occurrence that was already edited updates that event.',
            '',
            'Errors: `400` `not_a_series` when the event does not repeat, `404` `occurrence_not_found` when no occurrence starts at `occurrence_start`, `403` `calendar_event_not_editable`, `409` `calendar_event_cancelled`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    editOccurrence(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOccurrenceDto) {
        return this.events.editOccurrence(ctx, id, dto);
    }

    @Post(':id/cancel')
    @RequireAnyPermission('calendar.events.update_own', 'calendar.events.manage')
    @ApiOperation({
        summary: 'Cancel an event',
        description: [
            'Cancels an event, or with `occurrence_start` only that occurrence of a series. A cancelled event stays on the calendar as CANCELLED; use delete to move it to the trash.',
            '',
            'Cancelling a whole event also cancels the edited occurrences of a series and releases its room and equipment bookings. Copies in connected Google or Microsoft calendars are removed unless `remove_from_provider` is `false`. Member attendees are notified.',
            '',
            'Errors: `403` `calendar_event_not_editable`, `409` `calendar_event_cancelled` when it is already cancelled, `404` `occurrence_not_found`. Audited as `calendar_event.cancelled` or `calendar_event.occurrence_cancelled`; emits `calendar.event_cancelled`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelCalendarEventDto) {
        return this.events.cancel(ctx, id, dto);
    }

    @Post(':id/respond')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Respond to an invitation',
        description: [
            'Records your response to an event you are invited to: `ACCEPTED`, `TENTATIVE` or `DECLINED`, with an optional comment for the organizer. The response applies to the whole series for a recurring event.',
            '',
            'The organizer is notified. Answers `409` `not_an_attendee` when you are not on the attendee list and `404` `calendar_event_not_found` when the event cannot be reached. Audited as `calendar_event.responded`; emits `calendar.attendee_responded`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    respond(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RespondCalendarEventDto) {
        return this.events.respond(ctx, id, dto);
    }

    @Delete(':id')
    @RequireAnyPermission('calendar.events.delete_own', 'calendar.events.manage')
    @ApiOperation({
        summary: 'Delete an event',
        description: [
            'Moves an event to the Calendar trash, where it can be restored until the trash period ends. A recurring series takes its edited occurrences with it.',
            '',
            'Copies in connected Google or Microsoft calendars are removed too, unless `remove_from_provider=false`, which leaves them there without syncing. Answers `403` `calendar_event_not_deletable` when you are neither the organizer nor allowed to manage the calendar, and `404` `calendar_event_not_found`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_ID)
    @ApiQuery({ name: 'remove_from_provider', required: false, type: Boolean, description: 'Also remove the copies in connected Google and Microsoft calendars. Default `true`; `false` leaves them there, no longer synced.' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query('remove_from_provider') removeFromProvider?: string) {
        return this.events.remove(ctx, id, removeFromProvider !== 'false');
    }
}

/** 19 §2, §4, §5, §10 — calendars, sharing, event types, my preferences, member directory for pickers. */
@ApiTags('Calendar · Calendars')
@ApiBearerAuth()
@Controller('calendar')
@UseGuards(JwtGuard, PermissionsGuard)
export class CalendarsController {
    constructor(
        private readonly calendars: CalendarsService,
        private readonly feed: CalendarFeedService,
        private readonly sources: CalendarSourcesService,
    ) { }

    @Get('sources')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List calendar sources',
        description: [
            'Returns `{ data }`: the sources that can appear on your calendar, each with its `key`, `label`, `description`, `group`, `always_on`, `enabled` (on for you) and `syncable` (can be pushed to a connected calendar). Events and reminders are always on.',
            '',
            'The optional sources are dates from other apps, such as CRM follow-ups and calls, task and ticket due dates, project milestones, leave and holidays, contract dates, invoice and bill due dates and access reviews. Only sources whose app you can read are listed. Turn sources on through `calendar_sources` in your preferences and read their items from the items endpoint.',
        ].join('\n'),
    })
    sourceCatalog(@CurrentOrg() ctx: OrgContext) {
        return this.sources.catalog(ctx);
    }

    @Get('items')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List calendar source items in a range',
        description: [
            'Returns `{ data, sources }`: the non-event items in `[from, to)` from your calendar sources (your reminders and the dates of the optional sources you turned on), sorted by start, and the source keys that were read.',
            '',
            'Without `sources`, every source on your calendar is read; pass `sources=key,key` for a subset or an empty `sources=` for none. Sources you cannot read are skipped. The range may span at most 120 days (`400` `range_too_large`; `400` `invalid_range` when `to` is not after `from`).',
        ].join('\n'),
    })
    items(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CalendarItemsQuerySchema)) query: CalendarItemsQuery) {
        return this.sources.items(ctx, query);
    }

    @Get('calendars')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List calendars',
        description: [
            'Returns the calendars you can reach, with your `role` on each (`FREE_BUSY`, `READ`, `WRITE` or `MANAGE`), whether you are subscribed, the owner or scope (team, project, customer, branch) and the number of upcoming events. Your personal calendar is created on first use.',
            '',
            "Filter by `kind` or `search` on the name; `archived=true` lists archived calendars instead. Other members' personal calendars appear only when you can read them, not when shared as free/busy only.",
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CalendarListQuerySchema)) query: CalendarListQuery) {
        return this.calendars.list(ctx, query);
    }

    @Get('calendars/:id')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Get a calendar',
        description: [
            'Returns one calendar with its owner and scope (team, project, customer, branch), your `role`, `can_manage` and `feed_enabled` (whether its iCal subscription link is on; the secret is never returned). Its shares are included when your role on it is `MANAGE`.',
            '',
            "Answers `404` `calendar_not_found` when the calendar does not exist, or when it is another member's personal calendar that you can only see as free/busy.",
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calendars.findOne(ctx, id);
    }

    @Post('calendars')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Create a calendar',
        description: [
            'Creates a calendar of kind `PERSONAL`, `TEAM`, `PROJECT`, `CUSTOMER`, `BRANCH` or `ORGANIZATION`. Scoped kinds need their target: `team_id`, `project_id`, `company_id` or `branch_id` (`400` `team_required`, `project_required`, `company_required` or `branch_required`). External and resource calendars are created by sync and resources, not here.',
            '',
            'Any member who may create events can create a personal calendar; the other kinds need permission to manage calendars (`403` `permission_denied`). Audited as `calendar.created`; emits `calendar.calendar_created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCalendarDto) {
        return this.calendars.create(ctx, dto);
    }

    @Patch('calendars/:id')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Update a calendar',
        description: [
            "Updates a calendar's name, description, color, time zone, scope, default visibility or free/busy-only flag. Send only the fields to change.",
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). The kind cannot change (`400` `calendar_kind_immutable`). Answers `404` `calendar_not_found`. Audited as `calendar.updated`; emits `calendar.calendar_updated`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCalendarDto) {
        return this.calendars.update(ctx, id, dto);
    }

    @Post('calendars/:id/archive')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Archive a calendar',
        description: [
            'Archives a calendar: it and its events disappear from calendar views and lists, and nothing is deleted. Restore it at any time.',
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). Your default personal calendar cannot be archived (`409` `default_calendar`). Audited as `calendar.archived`; emits `calendar.calendar_archived`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calendars.archive(ctx, id, true);
    }

    @Post('calendars/:id/restore')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Restore a calendar',
        description: [
            'Restores an archived calendar, so it and its events appear again in calendar views and lists. Restoring a calendar that is not archived changes nothing.',
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). Answers `404` `calendar_not_found`. Audited as `calendar.restored`; emits `calendar.calendar_restored`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calendars.archive(ctx, id, false);
    }

    @Post('calendars/:id/shares')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Share a calendar',
        description: [
            'Shares a calendar with exactly one member (`membership_id`) or team (`team_id`) at a role: `FREE_BUSY` (times only), `READ`, `WRITE` (add and edit events) or `MANAGE` (also settings and sharing). Sharing again with the same member or team updates the role. An optional `expires_at` ends the share automatically.',
            '',
            'Errors: `400` `share_target_required` when neither or both targets are sent, `404` for an unknown member or team, `403` `calendar_not_manageable`. A member who receives a share is notified. Audited as `calendar.shared`; emits `calendar.calendar_shared`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    share(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShareCalendarDto) {
        return this.calendars.share(ctx, id, dto);
    }

    @Delete('calendars/:id/shares/:shareId')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Remove a calendar share',
        description: [
            'Removes one share from a calendar. The member or team loses the access that share gave them right away; access from other shares or permissions stays.',
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). Answers `404` `share_not_found` when the share does not belong to this calendar. Audited as `calendar.unshared`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    @ApiParam({ name: 'shareId', description: 'ID of the share to remove (UUID), as listed on the calendar.' })
    unshare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('shareId', ParseUUIDPipe) shareId: string) {
        return this.calendars.unshare(ctx, id, shareId);
    }

    @Post('calendars/:id/feed')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Turn on or rotate the iCal link',
        description: [
            'Turns on the read-only iCal subscription link of a calendar, or replaces it with a new one. Returns `{ calendar_id, url, feed_enabled, feed_token_rotated_at }`.',
            '',
            'The `url` contains a secret and is shown only in this response; only a hash is stored. Rotating makes the previous link stop working at once. Anyone with the link can read the calendar\'s events in Google, Apple or Outlook calendars, with private events shown as "Busy".',
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). Audited as `calendar.feed_enabled` or `calendar.feed_rotated`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    rotateFeed(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.feed.rotate(ctx, id);
    }

    @Delete('calendars/:id/feed')
    @RequireAnyPermission('calendar.calendars.manage', 'calendar.events.create')
    @ApiOperation({
        summary: 'Revoke the iCal link',
        description: [
            'Turns off the iCal subscription link of a calendar. Subscribers stop receiving updates and the link answers `404`. Returns `{ calendar_id, feed_enabled: false }`; calling it when the link is already off changes nothing.',
            '',
            'Allowed for the owner, members with a `MANAGE` share and calendar managers (`403` `calendar_not_manageable`). Audited as `calendar.feed_revoked`.',
        ].join('\n'),
    })
    @ApiParam(CALENDAR_ID)
    revokeFeed(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.feed.revoke(ctx, id);
    }

    @Get('event-types')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List event types',
        description: [
            "Returns the organization's event types, sorted by their order and then name. Each has a slug, color, default duration, visibility and reminders, whether it shows as busy and whether it is customer-facing.",
            '',
            'The system types (such as meeting, call and booking) are created on first use and marked `is_system`. Archived types are left out unless `archived=true`, which lists active and archived types together.',
        ].join('\n'),
    })
    @ApiQuery({ name: 'archived', required: false, type: Boolean, description: '`true` also lists archived event types. Default `false`.' })
    eventTypes(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.calendars.listEventTypes(ctx, archived === 'true');
    }

    @Post('event-types')
    @RequirePermission('calendar.event_types.manage')
    @ApiOperation({
        summary: 'Create an event type',
        description: [
            'Creates a custom event type with its defaults: duration, visibility, reminders, busy status and whether it is customer-facing. The slug is derived from the name when omitted.',
            '',
            'New events of this type take these defaults when the request leaves them out. Answers `409` `event_type_slug_taken` when the slug is already used. Audited as `calendar_event_type.created`; emits `calendar.event_type_created`.',
        ].join('\n'),
    })
    createEventType(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateEventTypeDto) {
        return this.calendars.createEventType(ctx, dto);
    }

    @Patch('event-types/:id')
    @RequirePermission('calendar.event_types.manage')
    @ApiOperation({
        summary: 'Update an event type',
        description: [
            'Updates an event type. Send only the fields to change. Existing events keep their values; the new defaults apply to events created afterwards.',
            '',
            'System types can be renamed and recolored but keep their slug (`409` `system_event_type`). Answers `404` `event_type_not_found` and `409` `event_type_slug_taken`. Audited as `calendar_event_type.updated`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_TYPE_ID)
    updateEventType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEventTypeDto) {
        return this.calendars.updateEventType(ctx, id, dto);
    }

    @Post('event-types/:id/archive')
    @RequirePermission('calendar.event_types.manage')
    @ApiOperation({
        summary: 'Archive an event type',
        description: [
            'Archives a custom event type so it is no longer offered for new events. Events that already use it keep it. Archived types are listed with `archived=true` and can be restored at any time.',
            '',
            'System types cannot be archived (`409` `system_event_type`). Answers `404` `event_type_not_found`. Audited as `calendar_event_type.archived`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_TYPE_ID)
    archiveEventType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calendars.archiveEventType(ctx, id);
    }

    @Post('event-types/:id/restore')
    @RequirePermission('calendar.event_types.manage')
    @ApiOperation({
        summary: 'Restore an event type',
        description: [
            'Restores an archived event type so it is offered for new events again and appears in the default event type list. Restoring a type that is not archived changes nothing.',
            '',
            'Answers `404` `event_type_not_found` when the type does not exist in your organization. Audited as `calendar_event_type.restored`.',
        ].join('\n'),
    })
    @ApiParam(EVENT_TYPE_ID)
    restoreEventType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.calendars.restoreEventType(ctx, id);
    }

    @Get('preferences/me')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Get my calendar preferences',
        description: [
            'Returns your calendar preferences with defaults filled in when you never saved them: default calendar, time zone, default view, week start, weekends and declined events, default event duration and reminders, overlay calendars, the optional calendar sources you added and the availability schedule used for your free/busy.',
            '',
            "`timezone` is the zone you saved, or `null`; `effective_timezone` is the zone actually used, falling back to your profile and then the organization's default.",
        ].join('\n'),
    })
    preferences(@CurrentOrg() ctx: OrgContext) {
        return this.calendars.getPreferences(ctx);
    }

    @Put('preferences/me')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Update my calendar preferences',
        description: [
            'Saves your calendar preferences. Send only the fields to change; `null` clears a nullable field back to its default.',
            '',
            'The default calendar must be one you can write to (`404` `calendar_not_found`), the time zone must be a valid IANA zone (`400` `invalid_timezone`), the availability schedule must be one of yours (`404` `schedule_not_found`) and every key in `calendar_sources` must be a known optional source (`400` `invalid_calendar_source`). Audited as `calendar_preference.updated`.',
        ].join('\n'),
    })
    updatePreferences(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateCalendarPreferenceDto) {
        return this.calendars.updatePreferences(ctx, dto);
    }

    @Get('people')
    @RequireAnyPermission('calendar.availability.read', 'calendar.events.create')
    @ApiOperation({
        summary: 'List members to invite',
        description: [
            'Returns active members of the organization for choosing attendees, hosts and share targets: membership ID, name, email, photo and job title, sorted by first name.',
            '',
            'Filter by `search` (name or email) or by `team_id` (current team members). Returns at most `limit` members: default 50, maximum 100.',
        ].join('\n'),
    })
    people(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PeopleQuerySchema)) query: PeopleQuery) {
        return this.calendars.people(ctx, query);
    }

    @Get('teams')
    @RequireAnyPermission('calendar.availability.read', 'calendar.events.create')
    @ApiOperation({
        summary: 'List teams',
        description: [
            "Returns the organization's active teams as `{ id, name }`, sorted by name.",
            '',
            'Use them as share targets for calendars, or to pick the members of a team for the free/busy view (filter the members list by `team_id`). Archived teams are left out.',
        ].join('\n'),
    })
    teams(@CurrentOrg() ctx: OrgContext) {
        return this.calendars.teams(ctx);
    }
}

/** 19 §6 — availability schedules, free/busy and slot suggestions. */
@ApiTags('Calendar · Availability')
@ApiBearerAuth()
@Controller('calendar/availability')
@UseGuards(JwtGuard, PermissionsGuard)
export class AvailabilityController {
    constructor(private readonly availability: AvailabilityService) { }

    @Get('schedules')
    @RequirePermission('calendar.availability.read')
    @ApiOperation({
        summary: 'List my availability schedules',
        description: [
            'Returns your availability schedules with their weekly windows and date overrides, the default schedule first.',
            '',
            'Schedules define your working hours for free/busy, meeting suggestions and booking links. When you have none, a Monday to Friday 09:00 to 17:00 schedule in your time zone is assumed. The schedule chosen in your preferences wins over the default one.',
        ].join('\n'),
    })
    schedules(@CurrentOrg() ctx: OrgContext) {
        return this.availability.listSchedules(ctx);
    }

    @Post('schedules')
    @RequirePermission('calendar.availability.manage')
    @ApiOperation({
        summary: 'Create an availability schedule',
        description: [
            'Creates an availability schedule for you: a name, an IANA time zone, weekly windows (`rules`: weekday plus `HH:MM` start and end) and optional date overrides that make a date unavailable or give it other hours.',
            '',
            'Your first schedule becomes the default; `is_default: true` makes a later one the default. Errors: `400` `invalid_timezone`, `400` `invalid_window` when a window does not end after it starts, `400` `overlapping_windows` when windows on the same day overlap. Audited as `calendar_availability.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateAvailabilityScheduleDto) {
        return this.availability.createSchedule(ctx, dto);
    }

    @Patch('schedules/:id')
    @RequirePermission('calendar.availability.manage')
    @ApiOperation({
        summary: 'Update an availability schedule',
        description: [
            'Updates one of your availability schedules. Send only the fields to change; `rules` and `overrides`, when sent, replace the existing lists entirely.',
            '',
            'Validation is the same as on create: `400` `invalid_timezone`, `invalid_window` or `overlapping_windows`. Answers `404` `schedule_not_found` when the schedule is not yours. Audited as `calendar_availability.updated`.',
        ].join('\n'),
    })
    @ApiParam(SCHEDULE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAvailabilityScheduleDto) {
        return this.availability.updateSchedule(ctx, id, dto);
    }

    @Delete('schedules/:id')
    @RequirePermission('calendar.availability.manage')
    @ApiOperation({
        summary: 'Archive an availability schedule',
        description: [
            'Archives one of your availability schedules. It stops being used for free/busy, suggestions and booking links; links or preferences that pointed to it fall back to your default schedule.',
            '',
            'Answers `404` `schedule_not_found` when the schedule is not yours. Audited as `calendar_availability.archived`.',
        ].join('\n'),
    })
    @ApiParam(SCHEDULE_ID)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.availability.removeSchedule(ctx, id);
    }

    @Get('free-busy')
    @RequirePermission('calendar.availability.read')
    @ApiOperation({
        summary: 'Get free/busy for members',
        description: [
            'Returns, for each member in `membership_ids` (comma-separated, 1 to 30), their working-hour intervals from their availability schedule and their busy blocks in `[from, to)`.',
            '',
            'Busy blocks carry event titles only when you may read the event (`calendar.calendars.read_team` or `calendar.events.read`, never for private events); otherwise they show as "Busy". Events marked as free are not busy. The range may span at most 62 days (`400` `range_too_large`; `400` `invalid_range` when `to` is not after `from`).',
        ].join('\n'),
    })
    freeBusy(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FreeBusyQuerySchema)) query: FreeBusyQuery) {
        return this.availability.freeBusy(ctx, query);
    }

    @Get('suggest')
    @RequirePermission('calendar.availability.read')
    @ApiOperation({
        summary: 'Suggest meeting times',
        description: [
            'Returns up to `limit` slots (default 10, maximum 50) of `duration` minutes (default 30) in `[from, to)` when every member in `membership_ids` is inside working hours and not busy.',
            '',
            'Slots start on a 15-minute grid, never in the past, sorted by start. Members are read the same way as in free/busy, so the range may span at most 62 days (`400` `range_too_large`). An empty list means no common free time in the range.',
        ].join('\n'),
    })
    suggest(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SuggestQuerySchema)) query: SuggestQuery) {
        return this.availability.suggest(ctx, query);
    }
}

/** 19 §6 — rooms and equipment. */
@ApiTags('Calendar · Resources')
@ApiBearerAuth()
@Controller('calendar/resources')
@UseGuards(JwtGuard, PermissionsGuard)
export class ResourcesController {
    constructor(private readonly resources: ResourcesService) { }

    @Get()
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'List rooms and equipment',
        description: [
            "Returns the organization's bookable resources (rooms, equipment, vehicles and others) with their branch, sorted by kind and then name.",
            '',
            "Filter by `kind` or `search` (name or location); `archived=true` lists archived resources instead of active ones. Book a resource by adding it to an event's `resource_ids`.",
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ResourceQuerySchema)) query: ResourceQuery) {
        return this.resources.list(ctx, query);
    }

    @Get('requests')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'List resource requests',
        description: [
            "Returns the resource bookings waiting for approval across the organization, oldest first: each with the resource, and the event's title, times and organizer.",
            '',
            'Only resources with `requires_approval` produce requests; bookings on cancelled events are left out. Approve or decline each one with the request endpoints.',
        ].join('\n'),
    })
    requests(@CurrentOrg() ctx: OrgContext) {
        return this.resources.requests(ctx);
    }

    @Get(':id/schedule')
    @RequireAnyPermission(...READ)
    @ApiOperation({
        summary: 'Get a resource schedule',
        description: [
            'Returns `{ resource, bookings }`: the resource and its approved and requested bookings in `[from, to)`, with recurring events expanded, sorted by start. Each booking has its start, end, status, event ID and title.',
            '',
            'Bookings on private events of other people show as "Busy" without an event ID. Answers `404` `resource_not_found`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    schedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(RangeSchema)) q: Range) {
        return this.resources.schedule(ctx, id, q.from, q.to);
    }

    @Post()
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Create a resource',
        description: [
            'Creates a bookable room, equipment, vehicle or other resource (kind defaults to `ROOM`) with optional code, capacity, location, color and branch. A resource calendar is created with it for conflict checks.',
            '',
            'With `requires_approval`, bookings start as requests that a resource manager approves. Errors: `409` `resource_code_taken`, `404` `branch_not_found`. Audited as `calendar_resource.created`; emits `calendar.resource_created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateResourceDto) {
        return this.resources.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Update a resource',
        description: [
            'Updates a resource. Send only the fields to change. A new name or color is copied to its resource calendar. Changing `requires_approval` affects new bookings only; existing requests and approvals keep their status.',
            '',
            'Errors: `404` `resource_not_found`, `404` `branch_not_found`, `409` `resource_code_taken`. Audited as `calendar_resource.updated`; emits `calendar.resource_updated`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateResourceDto) {
        return this.resources.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Archive a resource',
        description: [
            'Archives a resource and its resource calendar so it is no longer offered for booking. Existing bookings stay on their events, and requests already waiting stay in the approval list. Archived resources are listed with `archived=true` and can be restored at any time.',
            '',
            'Answers `404` `resource_not_found`. Audited as `calendar_resource.archived`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.resources.archive(ctx, id, true);
    }

    @Post(':id/restore')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Restore a resource',
        description: [
            'Restores an archived resource and its resource calendar so it can be booked again and appears in the resource list. Its existing bookings are unchanged. Restoring a resource that is not archived changes nothing.',
            '',
            'Answers `404` `resource_not_found`. Audited as `calendar_resource.restored`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.resources.archive(ctx, id, false);
    }

    @Post(':id/requests/:eventId/approve')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Approve a resource request',
        description: [
            'Approves the booking of this resource on an event. The optional `reason` is saved as the decision note. The event organizer is notified.',
            '',
            'Before approving, the resource is checked against its other approved bookings; a clash answers `409` `resource_conflict`. Answers `404` `resource_request_not_found` when the event did not request this resource. Audited as `calendar_resource.request_approved`; emits `calendar.resource_approved`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    @ApiParam({ name: 'eventId', description: 'ID of the event that requested the resource (UUID).' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: BookingActionDto) {
        return this.resources.decide(ctx, eventId, id, true, dto.reason);
    }

    @Post(':id/requests/:eventId/decline')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Decline a resource request',
        description: [
            'Declines the booking of this resource on an event. The optional `reason` is saved as the decision note. The event keeps its other details and the organizer is notified.',
            '',
            'Answers `404` `resource_request_not_found` when the event did not request this resource. Audited as `calendar_resource.request_declined`; emits `calendar.resource_declined`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    @ApiParam({ name: 'eventId', description: 'ID of the event that requested the resource (UUID).' })
    decline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: BookingActionDto) {
        return this.resources.decide(ctx, eventId, id, false, dto.reason);
    }
}

/** 19 §6 — booking links and bookings. */
@ApiTags('Calendar · Booking')
@ApiBearerAuth()
@Controller('calendar')
@UseGuards(JwtGuard, PermissionsGuard)
export class BookingLinksController {
    constructor(private readonly links: BookingLinksService) { }

    @Get('booking-links')
    @RequirePermission('calendar.booking_links.manage')
    @ApiOperation({
        summary: 'List booking links',
        description: [
            'Returns a paginated list of booking links with their hosts, event type, owner and customer, `public_path`, the count of upcoming confirmed or pending bookings and `stats_30d` (page views, bookings and conversion percentage over the last 30 days).',
            '',
            'Archived links are left out unless you filter by `status`. Filter by `audience` or `search` (name or slug). Sort by `name`, `created_at` (default) or `status`.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BookingLinkQuerySchema)) query: BookingLinkQuery) {
        return this.links.list(ctx, query);
    }

    @Get('booking-links/:id')
    @RequirePermission('calendar.booking_links.manage')
    @ApiOperation({
        summary: 'Get a booking link',
        description: [
            'Returns one booking link with its hosts in priority order, event type, owner, customer, settings, questions, `public_path`, daily stats for the last 30 days and the `stats_30d` totals.',
            '',
            'Works for links in any status, including paused and archived ones. Answers `404` `booking_link_not_found` when the link does not exist in your organization.',
        ].join('\n'),
    })
    @ApiParam(BOOKING_LINK_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.links.findOne(ctx, id);
    }

    @Get('booking-links/:id/slots')
    @RequirePermission('calendar.booking_links.manage')
    @ApiOperation({
        summary: 'Preview booking link slots',
        description: [
            'Returns the slots the public booking page would offer in `[from, to)`, computed the same way: host availability schedules minus busy time with buffers, limited by minimum notice, days ahead, slot interval and bookings per day. Each slot lists `host_ids` of the hosts free then.',
            '',
            'Single-host links use the first host; round robin offers a slot when any host is free; collective only when all are. The range is cut to 62 days. Works for links in any status. Answers `404` `booking_link_not_found`.',
        ].join('\n'),
    })
    @ApiParam(BOOKING_LINK_ID)
    slots(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(RangeSchema)) q: Range) {
        return this.links.previewSlots(ctx, id, new Date(q.from), new Date(q.to));
    }

    @Post('booking-links')
    @RequirePermission('calendar.booking_links.manage')
    @ApiOperation({
        summary: 'Create a booking link',
        description: [
            'Creates a booking link with its slug, hosts (1 to 20, in priority order), host assignment, duration, slot interval (defaults to the duration), buffers, notice, booking window, daily limit, location, questions and confirmation settings. You become the owner.',
            '',
            'Status defaults to `ACTIVE`; the event type defaults to the system booking type; an invalid time zone falls back to yours. Errors: `409` `booking_link_slug_taken`, `400` `duplicate_host`, `404` `host_not_found`, `event_type_not_found` or `company_not_found`. Audited as `booking_link.created`; emits `calendar.booking_link_created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateBookingLinkDto) {
        return this.links.create(ctx, dto);
    }

    @Patch('booking-links/:id')
    @RequirePermission('calendar.booking_links.manage')
    @ApiOperation({
        summary: 'Update a booking link',
        description: [
            'Updates a booking link. Send only the fields to change; `hosts`, when sent, replaces the whole host list. Set `status` to `PAUSED` to stop new bookings or `ARCHIVED` to retire the link. Existing bookings are not changed.',
            '',
            'Errors: `404` `booking_link_not_found`, `409` `booking_link_slug_taken`, `400` `duplicate_host`, `404` `host_not_found`, `event_type_not_found` or `company_not_found`. Audited as `booking_link.updated`; emits `calendar.booking_link_updated`.',
        ].join('\n'),
    })
    @ApiParam(BOOKING_LINK_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBookingLinkDto) {
        return this.links.update(ctx, id, dto);
    }

    @Get('bookings')
    @RequireAnyPermission('calendar.bookings.read', 'calendar.events.read_own')
    @ApiOperation({
        summary: 'List bookings',
        description: [
            'Returns a paginated list of bookings made through booking links, with the link, the host and `host_name`. With `calendar.bookings.read` you see every booking in the organization; otherwise only bookings where you are the host.',
            '',
            'Filter by `status`, `booking_link_id` or `search` (invitee name or email). `upcoming=true` keeps bookings that have not started yet, soonest first; otherwise sort by `starts_at` (default) or `created_at`.',
        ].join('\n'),
    })
    bookings(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BookingQuerySchema)) query: BookingQuery) {
        return this.links.listBookings(ctx, query);
    }

    @Get('bookings/:id')
    @RequireAnyPermission('calendar.bookings.read', 'calendar.events.read_own')
    @ApiOperation({
        summary: 'Get a booking',
        description: [
            "Returns one booking with the invitee's details and answers, the booking link and its questions, the host and the calendar event created for it.",
            '',
            'Hosts always see their own bookings; other bookings need `calendar.bookings.read`. Otherwise, and when the booking does not exist, it answers `404` `booking_not_found`.',
        ].join('\n'),
    })
    @ApiParam(BOOKING_ID)
    booking(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.links.findBooking(ctx, id);
    }

    @Post('bookings/:id/:action')
    @RequireAnyPermission('calendar.bookings.manage', 'calendar.events.update_own')
    @ApiOperation({
        summary: 'Confirm, cancel or close a booking',
        description: [
            "Changes a booking's status. `confirm` accepts a pending booking and confirms its event; `cancel` cancels a pending or confirmed booking and its event; `no-show` and `complete` close a confirmed booking. The optional `reason` is stored on a cancellation.",
            '',
            'Allowed for the host and booking managers (`403` `booking_not_manageable`). When the link sets `cancellation_notice_minutes`, a host without `calendar.bookings.manage` cannot cancel a booking that starts sooner than that (`409` `booking_cancellation_notice`); booking managers can, and the audit event notes it. Errors: `400` `invalid_booking_action` for another action, `409` `booking_invalid_transition` when the current status does not allow it, `404` `booking_not_found`. Audited as `calendar_booking.<action>`; emits `calendar.booking_confirmed`, `calendar.booking_cancelled`, `calendar.booking_no_show` or `calendar.booking_complete`.',
        ].join('\n'),
    })
    @ApiParam(BOOKING_ID)
    @ApiParam({ name: 'action', description: 'What to do: `confirm`, `cancel`, `no-show` or `complete`.', enum: ['confirm', 'cancel', 'no-show', 'complete'] })
    act(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Body() dto: BookingActionDto) {
        const map = { confirm: 'confirm', cancel: 'cancel', 'no-show': 'no_show', complete: 'complete' } as const;
        const a = map[action as keyof typeof map];
        if (!a) throw new BadRequestException({ message: 'Unknown booking action', code: 'invalid_booking_action' });
        return this.links.act(ctx, id, a, dto.reason);
    }
}

/** 19 §7 — public read-only iCalendar feed (secret link; rate limited per IP). */
@ApiTags('Calendar · Feed')
@Controller('calendar/feed')
@UseGuards(JwtGuard)
@Public()
export class CalendarFeedController {
    constructor(
        private readonly feed: CalendarFeedService,
        private readonly booking: PublicBookingService,
    ) { }

    @Get(':file')
    @Header('Content-Type', 'text/calendar; charset=utf-8')
    @Header('Cache-Control', 'private, max-age=300')
    @ApiProduces('text/calendar')
    @ApiOperation({
        summary: 'Download a calendar iCal feed',
        description: [
            'Public, no authentication: the secret in the file name is the credential. Returns one calendar as an iCalendar file for subscription in Google, Apple or Outlook calendars, covering events from 90 days ago to 400 days ahead (at most 3000).',
            '',
            'Private events, and every event of a free/busy-only calendar, are shown as "Busy" without details. Responses may be cached for 5 minutes. Rate limited to 60 requests per minute per IP (`429` `rate_limited`). Answers `404` `feed_not_found` when the link is malformed, revoked or rotated, or the calendar is archived.',
        ].join('\n'),
    })
    @ApiParam({ name: 'file', description: 'The secret feed token from the subscription URL, with or without the `.ics` extension.', example: 'k3J9xQ2mR8vT5wY1zA4bC7dE6fG0hI.ics' })
    ics(@Ip() ip: string, @Param('file') file: string) {
        this.booking.limit(`feed:${ip}`, 60, 60_000);
        return this.feed.render(file);
    }
}

/** 19 §6, §8 — public booking page API (no login, PUBLIC links only, rate limited). */
@ApiTags('Calendar · Public booking')
@Controller('public/booking-links')
@UseGuards(JwtGuard)
@Public()
export class PublicBookingController {
    constructor(private readonly booking: PublicBookingService) { }

    @Get(':id/slots')
    @ApiOperation({
        summary: 'List public booking slots',
        description: [
            "Public, no authentication. Returns the free slots of an active public booking link in `[from, to)` as `{ start, end }`, without host details. The range is cut to the link's notice and booking window, and to 62 days.",
            '',
            'Pass `duration` only when the link offers several durations (`400` `invalid_duration` otherwise). Slots are not held; booking re-checks them. Rate limited to 60 requests per minute per IP (`429` `rate_limited`). Answers `404` `booking_link_not_found` or `booking_link_unavailable` when the link is paused, archived or not public.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the booking link (UUID), as returned by the booking page.' })
    slots(@Ip() ip: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(PublicSlotsQuerySchema)) query: PublicSlotsQuery) {
        this.booking.limit(`slots:${ip}`, 60, 60_000);
        return this.booking.availableSlots(id, query);
    }

    @Get(':orgSlug/:slug')
    @ApiOperation({
        summary: 'Get a public booking page',
        description: [
            "Public, no authentication. Returns what a booking page shows: the link's ID, name, description, durations, time zone, location, questions, whether bookings need confirmation, booking window, the organization's name and logo, and the hosts' names and photos. Each call counts as a page view in the link's stats.",
            '',
            'Only `ACTIVE` links with the `PUBLIC` audience are served: `404` `booking_link_not_found` or `booking_link_unavailable`. Rate limited to 60 requests per minute per IP (`429` `rate_limited`).',
        ].join('\n'),
    })
    @ApiParam({ name: 'orgSlug', description: 'Slug of the organization, the first part of the booking page path.', example: 'acme' })
    @ApiParam({ name: 'slug', description: 'Slug of the booking link, the second part of the booking page path.', example: 'intro-call' })
    page(@Ip() ip: string, @Param('orgSlug') orgSlug: string, @Param('slug') slug: string) {
        this.booking.limit(`page:${ip}`, 60, 60_000);
        return this.booking.page(orgSlug, slug);
    }

    @Post(':id/bookings')
    @ApiOperation({
        summary: 'Book a slot',
        description: [
            'Public, no authentication. Books `starts_at` on an active public booking link for the invitee, after re-checking that the slot is still free. Creates a calendar event with the host as organizer and the invitee as guest, and notifies the hosts. Round robin picks the free host by priority, then the least recently booked.',
            '',
            'Links that require confirmation create a `PENDING` booking and a tentative event; others are `CONFIRMED`. Returns the status, times, host name, confirmation message and redirect URL.',
            '',
            'Errors: `409` `slot_taken` with up to 20 fresh `slots`, `400` `answer_required` or `answer_invalid` (with `field`), `400` `invalid_duration`, `404` `booking_link_unavailable`. Rate limited to 5 requests per 10 minutes per IP (`429` `rate_limited`). Audited as `calendar_booking.created`; emits `calendar.booking_created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the booking link (UUID), as returned by the booking page.' })
    book(@Ip() ip: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublicBookingDto) {
        this.booking.limit(`book:${ip}`, 5, 10 * 60_000);
        return this.booking.book(id, dto, ip ?? null);
    }
}
