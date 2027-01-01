import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AttendanceSource, LeaveApproverStrategy } from 'generated/prisma';
import { z } from 'zod';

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

/** Zod twin of UpdateHrSettingsDto for the MCP tool. */
export const UpdateHrSettingsSchema = z.object({
    default_weekly_hours: z.number().min(1).max(80).optional(),
    default_schedule: z.array(z.object({
        weekday: z.number().int().min(0).max(6).describe('0 = Sunday … 6 = Saturday.'),
        start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
        end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
        break_minutes: z.number().int().min(0).max(480).optional(),
        hours: z.number().min(0).max(24).optional(),
    })).max(7).optional().describe('Default working week; [] clears it.'),
    leave_approver_strategy: z.nativeEnum(LeaveApproverStrategy).optional(),
    leave_conflict_threshold_percent: z.number().min(0).max(100).optional(),
    attendance_required: z.boolean().optional(),
    allowed_clock_sources: z.array(z.nativeEnum(AttendanceSource)).optional(),
    late_tolerance_minutes: z.number().int().min(0).max(240).optional(),
    overtime_threshold_minutes: z.number().int().min(0).max(600).optional(),
    overtime_requires_approval: z.boolean().optional(),
    prefill_time_entries_from_attendance: z.boolean().optional(),
    target_utilization_percent: z.number().min(0).max(200).optional(),
    overload_threshold_percent: z.number().min(0).max(300).optional(),
    underutilized_threshold_percent: z.number().min(0).max(200).optional(),
    self_service_editable_fields: z.array(z.string()).optional(),
    profile_changes_require_approval: z.boolean().optional(),
    directory_visible_fields: z.array(z.string()).optional(),
    notify_birthdays: z.boolean().optional(),
    notify_anniversaries: z.boolean().optional(),
});
