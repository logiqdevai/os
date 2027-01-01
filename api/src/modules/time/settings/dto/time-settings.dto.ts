import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { TimeNonBillableCategory, TimeRoundingMode, TimesheetApproverPolicy, TimesheetPeriodType } from 'generated/prisma';
import { z } from 'zod';

export class UpdateTimeSettingsDto {
    @ApiProperty({ description: 'Timesheet period. Timesheets are currently built per week (`WEEKLY`); the other values are stored for future use.', enum: TimesheetPeriodType, required: false }) @IsOptional() @IsEnum(TimesheetPeriodType) period_type?: TimesheetPeriodType;
    @ApiProperty({ description: 'First day of the week for timesheets and the week grid: 0 = Sunday … 6 = Saturday. `null` means Monday.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(6) week_start?: number | null;
    @ApiProperty({ description: 'When `true`, submitted timesheets wait for an approver. When `false`, submitting approves them at once.', required: false }) @IsOptional() @IsBoolean() require_approval?: boolean;
    @ApiProperty({ description: 'Who approves timesheets: `PROJECT_OWNER` (owners of the projects in the week), `TEAM_LEAD` (leads of the member\'s teams), `MANAGER` (the member\'s manager) or `SPECIFIC_MEMBER` (`default_approver_membership_id`). Project-level approvers are always added.', enum: TimesheetApproverPolicy, required: false }) @IsOptional() @IsEnum(TimesheetApproverPolicy) approver_policy?: TimesheetApproverPolicy;
    @ApiProperty({ description: 'Approver used for `SPECIFIC_MEMBER`, and as a fallback when the policy finds nobody. `null` to clear.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() default_approver_membership_id?: string | null;
    @ApiProperty({ description: 'When `true`, approving a timesheet or entry also locks it; only `time.entries.unlock` can reopen it.', required: false }) @IsOptional() @IsBoolean() lock_on_approval?: boolean;
    @ApiProperty({ description: 'When `true`, approvers may approve or reject their own time.', required: false }) @IsOptional() @IsBoolean() allow_self_approval?: boolean;
    @ApiProperty({ description: 'Organization-wide billable default for time on a project or ticket. Project and activity type defaults override it; internal time is always non-billable by default.', required: false }) @IsOptional() @IsBoolean() default_billable?: boolean;
    @ApiProperty({ description: 'When `true`, manual entries whose billability differs from the default need a `billable_override_reason`.', required: false }) @IsOptional() @IsBoolean() require_billable_override_reason?: boolean;
    @ApiProperty({ description: 'Round durations to this many minutes (1–60). `1` disables rounding.', required: false }) @IsOptional() @IsInt() @Min(1) @Max(60) rounding_increment_minutes?: number;
    @ApiProperty({ description: 'How durations are rounded to the increment: `NONE`, `NEAREST`, `UP` or `DOWN`. Rounded durations never go below one increment.', enum: TimeRoundingMode, required: false }) @IsOptional() @IsEnum(TimeRoundingMode) rounding_mode?: TimeRoundingMode;
    @ApiProperty({ description: 'Shortest allowed entry in minutes (after rounding). `null` for no minimum.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(480) min_entry_minutes?: number | null;
    @ApiProperty({ description: 'Most hours a member can log on one day across all entries (1–24). `null` for no limit.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsNumber() @Min(1) @Max(24) max_hours_per_day?: number | null;
    @ApiProperty({ description: 'When `false`, entries with start and end times cannot overlap other timed entries of the same member on that day.', required: false }) @IsOptional() @IsBoolean() allow_overlapping_entries?: boolean;
    @ApiProperty({ description: 'When `false`, time cannot be logged for days after today.', required: false }) @IsOptional() @IsBoolean() allow_future_entries?: boolean;
    @ApiProperty({ description: 'When `true`, every entry needs a project.', required: false }) @IsOptional() @IsBoolean() require_project?: boolean;
    @ApiProperty({ description: 'When `true`, entries on a project need a task or a ticket.', required: false }) @IsOptional() @IsBoolean() require_task_or_ticket?: boolean;
    @ApiProperty({ description: 'When `true`, every entry needs a description.', required: false }) @IsOptional() @IsBoolean() require_description?: boolean;
    @ApiProperty({ description: 'When `true`, every entry needs an activity type.', required: false }) @IsOptional() @IsBoolean() require_activity_type?: boolean;
    @ApiProperty({ description: 'Entries dated more than this many days ago can no longer be created or changed, except by holders of `time.entries.update_team`. `null` for no window.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(365) edit_window_days?: number | null;
    @ApiProperty({ description: 'Lock date (`YYYY-MM-DD`): no time before this day can be created or changed. `null` removes the lock.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^\d{4}-\d{2}-\d{2}$/) locked_before_date?: string | null;
    @ApiProperty({ description: 'Minutes without activity after which a running timer is considered idle (1–240). `null` to turn off.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(240) idle_timeout_minutes?: number | null;
    @ApiProperty({ description: 'Hours after which a running timer is stopped automatically (1–48). `null` to turn off.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(48) timer_auto_stop_hours?: number | null;
    @ApiProperty({ description: 'When `true`, calendar events (timed, single events you organise or accepted) feed time suggestions. When `false`, suggestions come from task activity only.', required: false }) @IsOptional() @IsBoolean() calendar_capture_enabled?: boolean;
    @ApiProperty({ description: 'When `true`, time suggestions are generated automatically every morning (06:00 in the organization\'s timezone) for every member who can log time, from yesterday\'s and today\'s activity, and members with new suggestions get a notification. Members can always generate them by hand.', required: false }) @IsOptional() @IsBoolean() ai_suggestions_enabled?: boolean;
    @ApiProperty({ description: 'Prefill timesheets from attendance records.', required: false }) @IsOptional() @IsBoolean() attendance_prefill_enabled?: boolean;
    @ApiProperty({ description: 'When `true`, members who can log time and logged nothing that day (and are not on approved leave) get a reminder notification on the reminder days, at the reminder time in the organization\'s timezone.', required: false }) @IsOptional() @IsBoolean() missing_time_reminder_enabled?: boolean;
    @ApiProperty({ description: 'ISO days of the week (1 = Monday … 7 = Sunday) on which the missing-time reminder is sent. Empty means Monday to Friday.', required: false, type: [Number] }) @IsOptional() @IsArray() @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true }) missing_time_reminder_days?: number[];
    @ApiProperty({ description: 'Time of day (`HH:mm`, organization timezone) at which the missing-time and submission reminders are sent. `null` means 17:00.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) missing_time_reminder_time?: string | null;
    @ApiProperty({ description: 'When `true`, owners of timesheets that are still open or rejected `submission_reminder_offset_days` after the period ended get a reminder to submit them, at the reminder time.', required: false }) @IsOptional() @IsBoolean() submission_reminder_enabled?: boolean;
    @ApiProperty({ description: 'Days after the period ends that the submission reminder is sent (0–14).', required: false }) @IsOptional() @IsInt() @Min(0) @Max(14) submission_reminder_offset_days?: number;
    @ApiProperty({ description: 'Expected hours per week for members without a weekly capacity on their employee record (1–80). Used for timesheets and utilization.', required: false }) @IsOptional() @IsNumber() @Min(1) @Max(80) default_expected_hours_per_week?: number;
    @ApiProperty({ description: 'Target utilization in percent (0–100), shown in the utilization report. `null` for none.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsNumber() @Min(0) @Max(100) utilization_target_percent?: number | null;
    @ApiProperty({ description: 'When `true`, utilization counts only billable time; otherwise all logged time except leave.', required: false }) @IsOptional() @IsBoolean() utilization_billable_only?: boolean;
    @ApiProperty({ description: 'Currency for reports (ISO 4217). `null` to clear.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(/^[A-Z]{3}$/) reporting_currency?: string | null;
}

export class CreateActivityTypeDto {
    @ApiProperty({ example: 'Code review', description: 'Name of the activity type (1–80 characters). Must be unique in the organization.' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ required: false, description: 'What the activity covers, up to 500 characters.' }) @IsOptional() @IsString() @MaxLength(500) description?: string;
    @ApiProperty({ required: false, example: 'blue', description: 'Colour name used in the app, such as `blue`, `violet`, `amber`, `green`, `red` or `gray`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiProperty({ required: false, description: 'Billable default for time with this activity; it wins over the project and organization defaults. `null` inherits from the project, then the organization.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsBoolean() default_billable?: boolean | null;
    @ApiProperty({ enum: TimeNonBillableCategory, required: false, description: 'Category given to non-billable time with this activity when the entry does not set one.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsEnum(TimeNonBillableCategory) default_non_billable_category?: TimeNonBillableCategory | null;
    @ApiProperty({ required: false, description: 'Mark as the organization\'s default activity type. Only one type is the default; setting it clears the others.' }) @IsOptional() @IsBoolean() is_default?: boolean;
    @ApiProperty({ required: false, description: 'Position in lists; lower numbers come first.' }) @IsOptional() @IsInt() sort_order?: number;
}
export class UpdateActivityTypeDto extends PartialType(CreateActivityTypeDto) { }

export class UpdateProjectTimeSettingsDto {
    @ApiProperty({ required: false, description: 'Billable default for time on this project, overriding the organization default. `null` inherits the organization default.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsBoolean() default_billable?: boolean | null;
    @ApiProperty({ enum: TimeNonBillableCategory, required: false, description: 'Category given to non-billable time on this project when neither the entry nor its activity type sets one.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsEnum(TimeNonBillableCategory) default_non_billable_category?: TimeNonBillableCategory | null;
    @ApiProperty({ required: false, description: 'Activity type suggested for new time on this project. `null` to clear.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() default_activity_type_id?: string | null;
    @ApiProperty({ required: false, description: 'Member added as an approver for timesheets that contain time on this project. `null` to clear.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() approver_membership_id?: string | null;
    @ApiProperty({ required: false, description: '`false` blocks new time on the project and hides it from the project picker.' }) @IsOptional() @IsBoolean() time_tracking_enabled?: boolean;
    @ApiProperty({ required: false, description: '`true` lets only the project owner and active project members log time on it.' }) @IsOptional() @IsBoolean() members_only?: boolean;
    @ApiProperty({ required: false, description: '`true` requires a task or ticket on every entry for this project.' }) @IsOptional() @IsBoolean() require_task?: boolean;
    @ApiProperty({ required: false, description: 'Alert threshold as a percentage of the project\'s hour budget (1–500). `null` for no alert.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(500) hours_alert_percent?: number | null;
}

/** Zod twins of the settings DTOs for MCP tools (same fields and limits). */
const nullable = <T extends z.ZodTypeAny>(t: T) => t.nullable().optional();
export const UpdateTimeSettingsSchema = z.object({
    period_type: z.nativeEnum(TimesheetPeriodType).optional(),
    week_start: nullable(z.number().int().min(0).max(6)).describe('0 = Sunday … 6 = Saturday; null means Monday.'),
    require_approval: z.boolean().optional(),
    approver_policy: z.nativeEnum(TimesheetApproverPolicy).optional(),
    default_approver_membership_id: nullable(z.string().uuid()),
    lock_on_approval: z.boolean().optional(),
    allow_self_approval: z.boolean().optional(),
    default_billable: z.boolean().optional(),
    require_billable_override_reason: z.boolean().optional(),
    rounding_increment_minutes: z.number().int().min(1).max(60).optional(),
    rounding_mode: z.nativeEnum(TimeRoundingMode).optional(),
    min_entry_minutes: nullable(z.number().int().min(1).max(480)),
    max_hours_per_day: nullable(z.number().min(1).max(24)),
    allow_overlapping_entries: z.boolean().optional(),
    allow_future_entries: z.boolean().optional(),
    require_project: z.boolean().optional(),
    require_task_or_ticket: z.boolean().optional(),
    require_description: z.boolean().optional(),
    require_activity_type: z.boolean().optional(),
    edit_window_days: nullable(z.number().int().min(0).max(365)),
    locked_before_date: nullable(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).describe('No time before this day (YYYY-MM-DD) can be created or changed; null removes the lock.'),
    idle_timeout_minutes: nullable(z.number().int().min(1).max(240)),
    timer_auto_stop_hours: nullable(z.number().int().min(1).max(48)),
    calendar_capture_enabled: z.boolean().optional(),
    ai_suggestions_enabled: z.boolean().optional(),
    attendance_prefill_enabled: z.boolean().optional(),
    missing_time_reminder_enabled: z.boolean().optional(),
    missing_time_reminder_days: z.array(z.number().int().min(1).max(7)).optional().describe('ISO weekdays 1 = Monday … 7 = Sunday; empty means Monday to Friday.'),
    missing_time_reminder_time: nullable(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).describe('HH:mm in the organization timezone; null means 17:00.'),
    submission_reminder_enabled: z.boolean().optional(),
    submission_reminder_offset_days: z.number().int().min(0).max(14).optional(),
    default_expected_hours_per_week: z.number().min(1).max(80).optional(),
    utilization_target_percent: nullable(z.number().min(0).max(100)),
    utilization_billable_only: z.boolean().optional(),
    reporting_currency: nullable(z.string().regex(/^[A-Z]{3}$/)),
});

export const CreateActivityTypeSchema = z.object({
    name: z.string().min(1).max(80),
    description: z.string().max(500).optional(),
    color: z.string().max(20).optional().describe('blue, violet, amber, green, red, gray …'),
    default_billable: nullable(z.boolean()).describe('Wins over the project and organization defaults; null inherits.'),
    default_non_billable_category: nullable(z.nativeEnum(TimeNonBillableCategory)),
    is_default: z.boolean().optional().describe('Make it the organization default activity type (clears the others).'),
    sort_order: z.number().int().optional(),
});
export const UpdateActivityTypeSchema = CreateActivityTypeSchema.partial().extend({ id: z.string().uuid() });

export const UpdateProjectTimeSettingsSchema = z.object({
    project_id: z.string().uuid(),
    default_billable: nullable(z.boolean()).describe('null inherits the organization default.'),
    default_non_billable_category: nullable(z.nativeEnum(TimeNonBillableCategory)),
    default_activity_type_id: nullable(z.string().uuid()),
    approver_membership_id: nullable(z.string().uuid()).describe('Added as approver for timesheets with time on this project.'),
    time_tracking_enabled: z.boolean().optional().describe('false blocks new time on the project.'),
    members_only: z.boolean().optional().describe('Only the owner and project members can log time.'),
    require_task: z.boolean().optional(),
    hours_alert_percent: nullable(z.number().int().min(1).max(500)).describe('Alert threshold as % of the hour budget; null for none.'),
});

export const LookupQuerySchema = z.object({
    search: z.string().trim().optional().describe('Case-insensitive text to match (project name or code, task title, ticket subject or reference). Ignored by the members and activity types lists.'),
    project_id: z.string().uuid().optional().describe('For tasks and tickets: only those of this project (tickets without a project are included too).'),
    scope: z.enum(['mine', 'team', 'all']).optional().describe('For members: whose names to list, capped at your read permission. Default `all`.'),
    include_archived: z.enum(['true', 'false']).optional().describe('For activity types: `true` to include archived ones. Default `false`.'),
});

export type LookupQuery = z.infer<typeof LookupQuerySchema>;
