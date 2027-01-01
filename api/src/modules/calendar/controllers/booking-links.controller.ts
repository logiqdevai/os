import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { BookingLinksService } from '../booking-links.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BookingActionDto, BookingLinkQuery, BookingLinkQuerySchema, BookingQuery, BookingQuerySchema, CreateBookingLinkDto, UpdateBookingLinkDto } from '../dto/booking.dto';
import { CalendarRange, CalendarRangeSchema } from '../dto/calendar-range-query.schema';

export const BOOKING_LINK_ID = { name: 'id', description: 'ID of the booking link (UUID).' };

export const BOOKING_ID = { name: 'id', description: 'ID of the booking (UUID).' };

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
    slots(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CalendarRangeSchema)) q: CalendarRange) {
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
