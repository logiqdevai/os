import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CalendarEventsService } from '../calendar-events.service';
import { CalendarSyncService } from '../sync/calendar-sync.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ConferencingProvider } from 'generated/prisma';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { CALENDAR_READ_ANY } from '../calendar.constants';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CalendarEventQuery, CalendarEventQuerySchema, CancelCalendarEventDto, CreateCalendarEventDto, RespondCalendarEventDto, UpdateCalendarEventDto, UpdateOccurrenceDto } from '../dto/calendar-event.dto';

export const EVENT_ID = { name: 'id', description: 'ID of the calendar event (UUID). For an occurrence of a series, the ID of the series.' };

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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
