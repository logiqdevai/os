import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TimersService } from './timers.service';
import { StartTimerDto, UpdateTimerDto } from './dto/timer.dto';

const TIMER_ID = { name: 'id', description: 'ID of your running timer (UUID).' };

/** /time/timers — the caller's own running timer. */
@ApiTags('Time · Timers')
@ApiBearerAuth()
@Controller('time/timers')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimersController {
    constructor(private readonly timers: TimersService) { }

    @Get('current')
    @RequirePermission('time.entries.read_own')
    @ApiOperation({
        summary: 'Get my running timer',
        description: 'Returns `{ timer }`: your running or paused timer with its project, task, ticket and activity type, `elapsed_seconds` (working time so far, excluding paused time) and `is_paused`, or `timer: null` when none is running. Each member has at most one timer at a time.',
    })
    current(@CurrentOrg() ctx: OrgContext) {
        return this.timers.current(ctx);
    }

    @Post()
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Start a timer',
        description: [
            'Starts a timer for you, optionally for a project, task, ticket and activity type. A task or ticket sets the project. Nothing is validated against the time-entry rules yet; that happens when you stop it.',
            '',
            'If a timer is already running you get `409` `timer_running` with the running `timer` in the body. Send `stop_current: true` to stop it first (saving it as an entry) and start the new one. A merged ticket answers `409` `ticket_merged`; unknown task, ticket or project answer `404`. Emits `time.timer.started`.',
        ].join('\n'),
    })
    start(@CurrentOrg() ctx: OrgContext, @Body() dto: StartTimerDto) {
        return this.timers.start(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Update a running timer',
        description: 'Changes what the running timer is for (project, task, ticket, activity type, description, billable) without affecting its elapsed time. Only your own running timer can be changed (`404` `timer_not_found` otherwise).',
    })
    @ApiParam(TIMER_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTimerDto) {
        return this.timers.update(ctx, id, dto);
    }

    @Post(':id/stop')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Stop a timer',
        description: [
            'Stops the timer and saves it as one `DRAFT` time entry with source `TIMER`. The duration is the elapsed working time (paused time excluded, at least 1 minute) rounded with the organization\'s rule; the entry is dated on the day the timer started (UTC) and keeps the start and stop times.',
            '',
            'The entry goes through the same validation as a manual entry. If it fails (for example a required project is missing or the timesheet is closed), the error is returned and the timer keeps running so you can fix it and stop again. The response is `{ entry }`. Records the `time.timer.stopped` and `time.entry.created` audit events and emits `time.entry.created`.',
        ].join('\n'),
    })
    @ApiParam(TIMER_ID)
    stop(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.timers.stop(ctx, id);
    }

    @Post(':id/pause')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Pause a timer',
        description: 'Pauses the running timer; paused time is not counted. Pausing a timer that is already paused returns it unchanged.',
    })
    @ApiParam(TIMER_ID)
    pause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.timers.pause(ctx, id);
    }

    @Post(':id/resume')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Resume a timer',
        description: 'Resumes a paused timer and adds the pause (rounded to whole minutes) to its paused time. Resuming a timer that is not paused returns it unchanged.',
    })
    @ApiParam(TIMER_ID)
    resume(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.timers.resume(ctx, id);
    }

    @Post(':id/discard')
    @RequirePermission('time.entries.create_own')
    @ApiOperation({
        summary: 'Discard a timer',
        description: 'Throws the running timer away without creating a time entry. The elapsed time is recorded in the `time.timer.discarded` audit event. Emits `time.timer.discarded`.',
    })
    @ApiParam(TIMER_ID)
    discard(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.timers.discard(ctx, id);
    }
}
