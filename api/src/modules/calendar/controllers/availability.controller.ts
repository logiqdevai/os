import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { AvailabilityService } from '../availability.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CreateAvailabilityScheduleDto, FreeBusyQuery, FreeBusyQuerySchema, SuggestQuery, SuggestQuerySchema, UpdateAvailabilityScheduleDto } from '../dto/availability.dto';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';

export const SCHEDULE_ID = { name: 'id', description: 'ID of one of your availability schedules (UUID).' };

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
