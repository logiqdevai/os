import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { TimeNonBillableCategory } from 'generated/prisma';
import { z } from 'zod';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateTimeEntryDto {
    @ApiProperty({ example: '2026-11-11', description: 'Day the work was done (`YYYY-MM-DD`). Decides which weekly timesheet the entry belongs to.' }) @Matches(DATE, { message: 'date must be YYYY-MM-DD' }) date: string;
    @ApiProperty({ required: false, example: '2026-11-11T09:00:00Z', description: 'Start time (ISO 8601 date-time). Together with `end_at` the duration is computed from the two and `duration_minutes` is ignored.' }) @IsOptional() @IsDateString() start_at?: string;
    @ApiProperty({ required: false, example: '2026-11-11T10:30:00Z', description: 'End time (ISO 8601 date-time); must be after `start_at`.' }) @IsOptional() @IsDateString() end_at?: string;
    @ApiProperty({ required: false, example: 90, description: 'Duration in minutes (1–1440), used when `start_at` and `end_at` are not both given. Rounded with the organization\'s rounding rule.' }) @IsOptional() @IsInt() @Min(1) @Max(1440) duration_minutes?: number;
    @ApiProperty({ required: false, description: 'Project the time is for. `null` for internal time. Must match the project of `task_id` / `ticket_id` when those are set.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() project_id?: string | null;
    @ApiProperty({ required: false, description: 'Task the time is for; its project is used when `project_id` is omitted.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() task_id?: string | null;
    @ApiProperty({ required: false, description: 'Support ticket the time is for; its project is used when `project_id` is omitted. Merged tickets are refused (`ticket_merged`).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() ticket_id?: string | null;
    @ApiProperty({ required: false, description: 'Activity type (for example Development or Meeting). Can set the billable default and pick an activity-specific rate.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() activity_type_id?: string | null;
    @ApiProperty({ required: false, description: 'What the time was spent on, up to 2,000 characters.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(2000) description?: string | null;
    @ApiProperty({ required: false, description: 'Whether the time is billable. Omit to use the default from the activity type, then the project, then the organization.' }) @IsOptional() @IsBoolean() is_billable?: boolean;
    @ApiProperty({ required: false, description: 'Why `is_billable` differs from the default. Required when the organization asks for override reasons.' }) @IsOptional() @IsString() @MaxLength(500) billable_override_reason?: string;
    @ApiProperty({ enum: TimeNonBillableCategory, required: false, description: 'Category of non-billable time, used in reports and utilization (`LEAVE` reduces expected hours). Ignored for billable entries; defaults from the activity type or project, or `INTERNAL` for time without a project.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsEnum(TimeNonBillableCategory) non_billable_category?: TimeNonBillableCategory | null;
    @ApiProperty({ required: false, description: 'Membership ID of the member the time is for. Omit to log your own time; another member needs `time.entries.create_team`. Cannot be changed on update.' }) @IsOptional() @IsUUID() membership_id?: string;
}

export class UpdateTimeEntryDto extends PartialType(CreateTimeEntryDto) { }

export class ReasonDto {
    @ApiProperty({ description: 'Why you are doing this (3–1,000 characters). Stored on the record and in the audit trail.' }) @IsString() @MinLength(3) @MaxLength(1000) reason: string;
}

export class OptionalReasonDto {
    @ApiProperty({ required: false, description: 'Optional note, up to 1,000 characters, stored in the audit trail.' }) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}

export class WeekGridRowDto {
    @ApiProperty({ required: false, description: 'Project of the row; `null` or omitted for internal time.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() project_id?: string | null;
    @ApiProperty({ required: false, description: 'Task of the row.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() task_id?: string | null;
    @ApiProperty({ required: false, description: 'Activity type of the row.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() activity_type_id?: string | null;
    @ApiProperty({ description: 'Whether the row\'s time is billable. Part of what identifies the row: existing entries match a cell only when project, task, activity type and billability are all equal.' }) @IsBoolean() is_billable: boolean;
    @ApiProperty({ required: false, description: 'Description applied to entries created or updated from this row.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ description: 'Minutes per day, keyed by date (`YYYY-MM-DD`). `0` deletes the entry in that cell; days outside the week are skipped.', example: { '2026-11-09': 120, '2026-11-10': 0 } }) @IsObject() days: Record<string, number>;
}

export class WeekGridDto {
    @ApiProperty({ example: '2026-11-09', description: 'Any day of the week to save (`YYYY-MM-DD`); the week follows the organization\'s `week_start` setting.' }) @Matches(DATE) period_start: string;
    @ApiProperty({ required: false, description: 'Membership ID whose week to save. Omit for your own week; another member needs `time.entries.update_team` and `time.entries.create_team`.' }) @IsOptional() @IsUUID() membership_id?: string;
    @ApiProperty({ type: [WeekGridRowDto], description: 'Grid rows, up to 100.' }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => WeekGridRowDto) rows: WeekGridRowDto[];
}

const nullableUuid = z.string().uuid().nullable().optional();

/** Zod twin of CreateTimeEntryDto for MCP tools. */
export const CreateTimeEntrySchema = z.object({
    date: z.string().regex(DATE),
    start_at: z.string().datetime().optional(),
    end_at: z.string().datetime().optional(),
    duration_minutes: z.number().int().min(1).max(1440).optional(),
    project_id: nullableUuid,
    task_id: nullableUuid,
    ticket_id: nullableUuid,
    activity_type_id: nullableUuid,
    description: z.string().max(2000).nullable().optional(),
    is_billable: z.boolean().optional(),
    billable_override_reason: z.string().max(500).optional(),
    non_billable_category: z.nativeEnum(TimeNonBillableCategory).nullable().optional(),
    membership_id: z.string().uuid().optional(),
});

export const UpdateTimeEntrySchema = CreateTimeEntrySchema.partial().extend({ id: z.string().uuid() });

/** Zod twins of WeekGridDto / ReasonDto / OptionalReasonDto for MCP tools. */
export const WeekGridSchema = z.object({
    period_start: z.string().regex(DATE).describe('Any day of the week to save (YYYY-MM-DD).'),
    membership_id: z.string().uuid().optional().describe('Whose week to save; omit for your own. Another member needs time.entries.update_team and time.entries.create_team.'),
    rows: z.array(z.object({
        project_id: nullableUuid,
        task_id: nullableUuid,
        activity_type_id: nullableUuid,
        is_billable: z.boolean(),
        description: z.string().max(2000).optional(),
        days: z.record(z.string(), z.number()).describe('Minutes per day keyed by YYYY-MM-DD; 0 deletes the entry in that cell.'),
    })).max(100).describe('Grid rows, up to 100. A row is identified by project, task, activity type and billability.'),
});
export const ReasonSchema = z.object({ reason: z.string().min(3).max(1000).describe('Why (3-1,000 characters); stored on the record and in the audit trail.') });
export const OptionalReasonSchema = z.object({ reason: z.string().max(1000).optional().describe('Optional note, stored in the audit trail.') });
