import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Ip, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { PublicBookingService } from '../public-booking.service';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { PublicBookingDto, PublicSlotsQuery, PublicSlotsQuerySchema } from '../dto/booking.dto';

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
