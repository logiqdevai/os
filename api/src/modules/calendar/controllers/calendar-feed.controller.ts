import { ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Header, Ip, Param, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { CalendarFeedService } from '../calendar-feed.service';
import { PublicBookingService } from '../public-booking.service';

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
