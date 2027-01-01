import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CalendarsService } from '../calendars.service';
import { CalendarFeedService } from '../calendar-feed.service';
import { CalendarSourcesService } from '../sources/calendar-sources.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { CALENDAR_READ_ANY } from '../calendar.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CalendarItemsQuery, CalendarItemsQuerySchema } from '../dto/calendar-sources.dto';
import { CalendarListQuery, CalendarListQuerySchema, CreateCalendarDto, CreateEventTypeDto, PeopleQuery, PeopleQuerySchema, ShareCalendarDto, UpdateCalendarDto, UpdateCalendarPreferenceDto, UpdateEventTypeDto } from '../dto/calendar.dto';

export const CALENDAR_ID = { name: 'id', description: 'ID of the calendar (UUID).' };

export const EVENT_TYPE_ID = { name: 'id', description: 'ID of the event type (UUID).' };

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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
    @RequireAnyPermission(...CALENDAR_READ_ANY)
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
