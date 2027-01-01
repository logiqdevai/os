import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { P } from '../common/people.utils';
import { AttendanceService } from './attendance.service';
import {
    AttendanceBoardQuery, AttendanceBoardQuerySchema, AttendanceQuery, AttendanceQuerySchema, BreakDto, ClockInDto, ClockOutDto, EditRecordDto, EditSessionDto, ManualAttendanceDto,
} from './dto/attendance.dto';

const uuid = new ParseUUIDPipe();

@ApiTags('People · Attendance')
@ApiBearerAuth()
@Controller('people/attendance')
@UseGuards(JwtGuard, PermissionsGuard)
export class AttendanceController {
    constructor(private readonly attendance: AttendanceService) { }

    @Get('me')
    @RequireAnyPermission(P.attReadOwn, P.attRecordOwn)
    @ApiOperation({
        summary: 'Get my clock card',
        description: [
            'Returns your attendance state for the current week, the same shape every clock action returns:',
            '',
            '- `today`: today\'s attendance record with its sessions and breaks, or `null`;',
            '- `open_session` and `open_break`: what is running now, or `null`;',
            '- `week`: Monday to Sunday, each day with `scheduled_hours` from your work schedule (0 on holidays), the `holiday` name and the `record`;',
            '- `allowed_sources`: the clock sources HR settings allow.',
            '',
            'Answers `404` `employee_record_missing` when you have no employee record.',
        ].join('\n'),
    })
    me(@CurrentOrg() ctx: OrgContext) {
        return this.attendance.me(ctx);
    }

    @ApiOperation({
        summary: 'Clock in',
        description: [
            'Starts a clock session for you now. Today\'s attendance record is created on the first clock-in of the day (with the scheduled minutes from your work schedule, 0 on a holiday) and set to `CLOCKED_IN`. Lateness is calculated from the scheduled start time of the day minus the late tolerance in HR settings; flexible schedules are never late.',
            '',
            'Returns your clock card. Records an audit event and publishes `employees.attendance.clocked_in` with `late_minutes`.',
            '',
            '**Errors.** `403` `clock_source_not_allowed` when `source` (default `WEB`) is not allowed in HR settings; `409` `already_clocked_in` when a session is already open.',
        ].join('\n'),
    })
    @Post('clock-in')
    @RequirePermission(P.attRecordOwn)
    clockIn(@CurrentOrg() ctx: OrgContext, @Body() dto: ClockInDto) {
        return this.attendance.clockIn(ctx, dto);
    }

    @ApiOperation({
        summary: 'Clock out',
        description: [
            'Ends your open clock session now, and any break still running in it. The day is then recalculated: worked minutes (sessions minus unpaid breaks), break minutes, overtime above the scheduled minutes plus the overtime threshold in HR settings, and early leave when you worked less than scheduled. The record becomes `COMPLETED`. Overtime is approved at once unless HR settings require approval; then the employee\'s manager is notified (`employees.attendance.overtime_pending`).',
            '',
            'Returns your clock card. Records an audit event and publishes `employees.attendance.clocked_out` with worked and overtime minutes. Answers `409` `not_clocked_in` when no session is open.',
        ].join('\n'),
    })
    @Post('clock-out')
    @RequirePermission(P.attRecordOwn)
    clockOut(@CurrentOrg() ctx: OrgContext, @Body() dto: ClockOutDto) {
        return this.attendance.clockOut(ctx, dto);
    }

    @ApiOperation({
        summary: 'Start a break',
        description: 'Starts a break in your open clock session. `kind` defaults to `UNPAID`; unpaid breaks are subtracted from worked time, paid ones are not. Returns your clock card and records an audit event. Answers `409` `not_clocked_in` when you are not clocked in, and `409` `already_on_break` when a break is already running.',
    })
    @Post('break/start')
    @RequirePermission(P.attRecordOwn)
    startBreak(@CurrentOrg() ctx: OrgContext, @Body() dto: BreakDto) {
        return this.attendance.startBreak(ctx, dto);
    }

    @ApiOperation({
        summary: 'End my break',
        description: 'Ends the break that is running in your open clock session and recalculates the day. Returns your clock card and records an audit event. Answers `409` `not_on_break` when no break is running.',
    })
    @Post('break/end')
    @RequirePermission(P.attRecordOwn)
    endBreak(@CurrentOrg() ctx: OrgContext) {
        return this.attendance.endBreak(ctx);
    }

    @ApiOperation({
        summary: 'List attendance records',
        description: [
            'Returns a paginated list of daily attendance records, newest day first, each with its clock sessions, breaks and the employee (`name`, `is_me`).',
            '',
            '**Range.** `from` and `to` are inclusive dates; `to` defaults to today and `from` to 13 days before `to` (two weeks).',
            '',
            '**Filters.** `employee_id`, `team_id` (the employee\'s department) and `status`.',
            '',
            '**Scope.** With `employees.attendance.read_all` you see the employees in that scope; with only `employees.attendance.read_own` you see your own records.',
        ].join('\n'),
    })
    @Get('records')
    @RequireAnyPermission(P.attReadOwn, P.attReadAll)
    records(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AttendanceQuerySchema)) query: AttendanceQuery) {
        return this.attendance.records(ctx, query);
    }

    @Get('board')
    @RequirePermission(P.attReadAll)
    @ApiOperation({
        summary: 'Get the attendance board',
        description: [
            'Shows who is in on a day (today by default) for every active, onboarding, on-leave or offboarding employee in your `employees.attendance.read_all` scope, sorted by name (at most 500 employees). Filter by `team_id` (department).',
            '',
            'Each row has the employee, the day\'s `record` and a `state`: `CLOCKED_IN`, `ON_BREAK`, `CLOCKED_OUT`, `ON_LEAVE` (an approved leave request covers the day; `leave` holds the leave type name) or `NOT_IN`. `summary` counts clocked in (including on break), clocked out, on leave, not in and late.',
        ].join('\n'),
    })
    board(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AttendanceBoardQuerySchema)) query: AttendanceBoardQuery) {
        return this.attendance.board(ctx, query);
    }

    @Post('records')
    @RequirePermission(P.attManage)
    @ApiOperation({
        summary: 'Add a manual attendance entry',
        description: [
            'Records a clock session by hand for an employee in your `employees.attendance.manage` scope, for example a forgotten clock-in. The session is added to the attendance record of the clock-in day (created when missing) with source `MANUAL` and the `reason` as its note, and the day is recalculated.',
            '',
            'Returns the recalculated record and records an `attendance.record_edited` audit event with the reason. Errors: `400` `invalid_range` when clock-out is not after clock-in; `404` `employee_not_found` when the employee is outside your scope.',
        ].join('\n'),
    })
    addManual(@CurrentOrg() ctx: OrgContext, @Body() dto: ManualAttendanceDto) {
        return this.attendance.addManual(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update an attendance record',
        description: 'Changes the `status`, `work_location` or `note` of a daily attendance record, for example to mark a day `EXCUSED`. Times are edited per session instead. You are recorded as the editor, and an `attendance.record_edited` audit event stores the reason with the before and after values. Answers `404` `attendance_record_not_found`, or `employee_not_found` when the employee is outside your scope.',
    })
    @ApiParam({ name: 'id', description: 'ID of the attendance record (UUID).' })
    @Patch('records/:id')
    @RequirePermission(P.attManage)
    editRecord(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: EditRecordDto) {
        return this.attendance.editRecord(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update a clock session',
        description: 'Corrects the clock-in and/or clock-out time of a session and recalculates the day (worked, break, overtime and early-leave minutes). Setting `clock_out_at` on an open session closes it. You are recorded as the editor; an `attendance.record_edited` audit event stores the reason and the old and new times. Errors: `400` `invalid_range`; `404` `attendance_session_not_found` or `employee_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the clock session (UUID).' })
    @Patch('sessions/:id')
    @RequirePermission(P.attManage)
    editSession(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: EditSessionDto) {
        return this.attendance.editSession(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Approve overtime',
        description: 'Approves the overtime minutes of a daily attendance record for an employee in your `employees.attendance.manage` scope, recording you and the time. With the HR setting `overtime_requires_approval` off, overtime is approved automatically when it is recorded; with it on, the employee\'s manager is notified at clock-out (`employees.attendance.overtime_pending`) and a later change of the minutes resets the approval. Records an audit event and publishes `employees.attendance.overtime_approved`. Errors: `403` `self_approval` for your own record; `409` `no_overtime` when the day has none; `404` `attendance_record_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the attendance record (UUID).' })
    @Post('records/:id/approve-overtime')
    @RequirePermission(P.attManage)
    approveOvertime(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.attendance.approveOvertime(ctx, id);
    }
}
