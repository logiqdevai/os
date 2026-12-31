import { Body, Controller, Get, Injectable, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';
import { AttendanceSource, LeaveApproverStrategy, ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { PeopleAccessService } from '../common/people-access.service';
import { ANY_PEOPLE_KEY, DIRECTORY_FIELDS, P, SELF_SERVICE_FIELDS, defined } from '../common/people.utils';

/** One working weekday of the organization's default schedule (0 = Sunday … 6 = Saturday, like EmployeeWorkScheduleDay). */
export class DefaultScheduleDayDto {
    @ApiPropertyOptional({ description: 'Day of the week: 0 = Sunday … 6 = Saturday. If a weekday appears twice, the last entry wins.' }) @IsInt() @Min(0) @Max(6) weekday: number;
    @ApiPropertyOptional({ example: '09:00', description: 'Start time, `HH:MM` (24-hour).' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) start?: string;
    @ApiPropertyOptional({ example: '17:30', description: 'End time, `HH:MM` (24-hour).' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) end?: string;
    @ApiPropertyOptional({ description: 'Break in minutes (0–480), subtracted when hours are computed from `start` and `end`.' }) @IsOptional() @IsInt() @Min(0) @Max(480) break_minutes?: number;
    @ApiPropertyOptional({ description: 'Working hours that day (0–24). Computed from `start`, `end` and `break_minutes` when omitted; days with 0 hours are dropped.', example: 8 }) @IsOptional() @IsNumber() @Min(0) @Max(24) hours?: number;
}

export class UpdateHrSettingsDto {
    @ApiPropertyOptional({ description: 'Default weekly hours (1–80) for employees without a schedule or capacity of their own. Set automatically to the total of `default_schedule` when that is sent without this field.', example: 40 }) @IsOptional() @IsNumber() @Min(1) @Max(80) default_weekly_hours?: number;
    @ApiPropertyOptional({ type: [DefaultScheduleDayDto], description: 'Default working week for employees without their own work schedule. Send `[]` to clear it.' })
    @IsOptional() @IsArray() @ArrayMaxSize(7) @ValidateNested({ each: true }) @Type(() => DefaultScheduleDayDto) default_schedule?: DefaultScheduleDayDto[];
    @ApiPropertyOptional({ enum: LeaveApproverStrategy, description: 'Who approves leave: `DIRECT_MANAGER` (the employee\'s manager), `MANAGER_THEN_HR` (manager, then an HR approver), `HR` (any HR approver with the employee in scope). `CUSTOM` currently routes like `HR`.' }) @IsOptional() @IsEnum(LeaveApproverStrategy) leave_approver_strategy?: LeaveApproverStrategy;
    @ApiPropertyOptional({ description: 'Leave conflict threshold in percent of a team (0–100), or `null` for no check. When a leave request would put more than this share of the employee\'s team (same department, else same manager) off on one day, counting colleagues\' pending and approved leave, the request gets a `leave_team_threshold` policy warning and `has_conflicts`. It never blocks the request. Without a threshold any overlapping colleague sets `has_conflicts`.' }) @IsOptional() @IsNumber() @Min(0) @Max(100) leave_conflict_threshold_percent?: number;
    @ApiPropertyOptional({ description: 'Whether employees must clock in on every working day. When on, a daily job (02:00 UTC) gives each employee without an attendance record for the previous day a record: `ON_LEAVE` (approved leave), `HOLIDAY` (a full holiday) or `ABSENT`; an absent day notifies the employee and their manager (`employees.attendance.absent`). Days without scheduled hours are skipped.' }) @IsOptional() @IsBoolean() attendance_required?: boolean;
    @ApiPropertyOptional({ enum: AttendanceSource, isArray: true, description: 'Sources employees may clock in from; clocking in from any other source is refused.' }) @IsOptional() @IsArray() @IsEnum(AttendanceSource, { each: true }) allowed_clock_sources?: AttendanceSource[];
    @ApiPropertyOptional({ description: 'Minutes after the scheduled start before a clock-in counts as late (0–240).', example: 5 }) @IsOptional() @IsInt() @Min(0) @Max(240) late_tolerance_minutes?: number;
    @ApiPropertyOptional({ description: 'Minutes worked beyond the scheduled time before overtime is counted (0–600).', example: 15 }) @IsOptional() @IsInt() @Min(0) @Max(600) overtime_threshold_minutes?: number;
    @ApiPropertyOptional({ description: 'Whether overtime needs approval. When on, overtime stays unapproved until someone with `employees.attendance.manage` approves it, and the employee\'s manager is notified at clock-out (`employees.attendance.overtime_pending`); a later change of the minutes resets the approval. When off, overtime counts as approved as soon as it is recorded.' }) @IsOptional() @IsBoolean() overtime_requires_approval?: boolean;
    @ApiPropertyOptional({ description: 'Whether time entries should be prefilled from attendance. Stored for the organization.' }) @IsOptional() @IsBoolean() prefill_time_entries_from_attendance?: boolean;
    @ApiPropertyOptional({ description: 'Default target utilization in percent (0–200), used when an employee has no target of their own.', example: 80 }) @IsOptional() @IsNumber() @Min(0) @Max(200) target_utilization_percent?: number;
    @ApiPropertyOptional({ description: 'Allocation percent above which a week is `OVERLOADED` (0–300).', example: 110 }) @IsOptional() @IsNumber() @Min(0) @Max(300) overload_threshold_percent?: number;
    @ApiPropertyOptional({ description: 'Allocation percent below which a week is `UNDERUTILIZED` (0–200).', example: 60 }) @IsOptional() @IsNumber() @Min(0) @Max(200) underutilized_threshold_percent?: number;
    @ApiPropertyOptional({ type: [String], description: 'Profile fields employees may edit themselves (see `options.self_service_fields`; unknown names are dropped). An empty list means the default set.' }) @IsOptional() @IsArray() @IsString({ each: true }) self_service_editable_fields?: string[];
    @ApiPropertyOptional({ description: 'When `true`, self-service profile edits create change requests for HR instead of being applied directly.' }) @IsOptional() @IsBoolean() profile_changes_require_approval?: boolean;
    @ApiPropertyOptional({ type: [String], description: 'Fields shown on directory cards (see `options.directory_fields`; unknown names are dropped). An empty list means all directory fields.' }) @IsOptional() @IsArray() @IsString({ each: true }) directory_visible_fields?: string[];
    @ApiPropertyOptional({ description: 'Whether to send birthday notices. A daily job (07:00 UTC) notifies the employee and their manager (never the age). People hidden from the directory only get their own notice.' }) @IsOptional() @IsBoolean() notify_birthdays?: boolean;
    @ApiPropertyOptional({ description: 'Whether to send work-anniversary notices (whole years since `hire_date`). A daily job (07:00 UTC) notifies the employee, their manager and the colleagues of their department. People hidden from the directory only get their own notice.' }) @IsOptional() @IsBoolean() notify_anniversaries?: boolean;
}

/** Sorted, de-duplicated days with hours computed from start/end minus the break. */
export function normalizeSchedule(days: DefaultScheduleDayDto[]) {
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const byDay = new Map<number, { weekday: number; start: string | null; end: string | null; break_minutes: number; hours: number }>();
    for (const d of days) {
        const span = d.start && d.end ? Math.max(0, mins(d.end) - mins(d.start) - (d.break_minutes ?? 0)) / 60 : 0;
        byDay.set(d.weekday, { weekday: d.weekday, start: d.start ?? null, end: d.end ?? null, break_minutes: d.break_minutes ?? 0, hours: Math.round((d.hours ?? span) * 100) / 100 });
    }
    return [...byDay.values()].filter((d) => d.hours > 0).sort((a, b) => a.weekday - b.weekday);
}

@Injectable()
export class HrSettingsService {
    constructor(private readonly prisma: PrismaService, private readonly access: PeopleAccessService, private readonly audit: AuditService, private readonly events: EventsService) { }

    async get(ctx: OrgContext) {
        const [settings, branches] = await Promise.all([
            this.access.settings(ctx.organization_id),
            this.prisma.branch.findMany({ where: { organization_id: ctx.organization_id, archived_at: null }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        return { ...settings, options: { self_service_fields: SELF_SERVICE_FIELDS, directory_fields: DIRECTORY_FIELDS, branches } };
    }

    async update(ctx: OrgContext, dto: UpdateHrSettingsDto) {
        const before = await this.access.settings(ctx.organization_id);
        if (dto.self_service_editable_fields) dto.self_service_editable_fields = dto.self_service_editable_fields.filter((f) => (SELF_SERVICE_FIELDS as readonly string[]).includes(f));
        if (dto.directory_visible_fields) dto.directory_visible_fields = dto.directory_visible_fields.filter((f) => (DIRECTORY_FIELDS as readonly string[]).includes(f));
        const { default_schedule, ...rest } = dto;
        const data: Prisma.EmployeeHrSettingsUpdateInput = defined(rest);
        if (default_schedule) {
            const days = normalizeSchedule(default_schedule);
            data.default_schedule = days.length ? (days as unknown as Prisma.InputJsonValue) : Prisma.DbNull;
            // The weekly default follows the schedule so capacity and leave math stay consistent.
            if (days.length && dto.default_weekly_hours === undefined) data.default_weekly_hours = days.reduce((s, d) => s + d.hours, 0);
        }
        const row = await this.prisma.employeeHrSettings.update({ where: { organization_id: ctx.organization_id }, data });
        const changed = Object.keys(defined(dto));
        await this.audit.record(ctx, 'employee_settings.updated', { resource_type: 'employee_hr_settings', resource_id: ctx.organization_id, metadata: { before: Object.fromEntries(changed.map((k) => [k, (before as any)[k]])), after: dto } });
        this.events.publish(ctx, { event_key: 'employees.settings.updated', module: ModuleKey.EMPLOYEES, entity_kind: 'employee_hr_settings', entity_id: ctx.organization_id, payload: { fields: changed } });
        return row;
    }
}

@ApiTags('People · Settings')
@ApiBearerAuth()
@Controller('people/settings')
@UseGuards(JwtGuard, PermissionsGuard)
export class HrSettingsController {
    constructor(private readonly settings: HrSettingsService) { }

    @Get()
    @RequireAnyPermission(...ANY_PEOPLE_KEY)
    @ApiOperation({
        summary: 'Get HR settings',
        description: 'Returns the organization\'s People settings: default schedule and weekly hours, leave approval strategy, clock-in rules, overtime and lateness thresholds, capacity thresholds, self-service and directory fields, and notification preferences. The settings are created with defaults the first time they are read. `options` lists the allowed self-service fields, the allowed directory fields and the active branches, for building a settings form. Available to anyone with any People permission.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @ApiOperation({
        summary: 'Update HR settings',
        description: [
            'Updates the organization\'s People settings; omitted fields stay unchanged. Unknown names in `self_service_editable_fields` and `directory_visible_fields` are silently dropped.',
            '',
            '`default_schedule` is normalized: one entry per weekday, hours computed from start, end and break when not given, days with 0 hours removed. When it is sent without `default_weekly_hours`, the weekly hours become the schedule total. Changes apply to future calculations (leave days, lateness, overtime, capacity); existing records are not recalculated.',
            '',
            'Records an audit event with the old and new values and publishes `employees.settings.updated`. Returns the stored settings.',
        ].join('\n'),
    })
    @Put()
    @RequirePermission(P.settings)
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateHrSettingsDto) {
        return this.settings.update(ctx, dto);
    }
}
