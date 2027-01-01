import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { ModuleKey, ScheduledJobKind, ScheduledJobRunStatus, ScheduledJobStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class CreateJobDto {
    @ApiProperty({ example: 'weekly-pipeline-report', description: 'Stable identifier, unique in the organization: 3–81 lowercase letters, digits, dots, dashes or underscores, starting with a letter or digit. Cannot be changed later.' }) @Matches(/^[a-z0-9][a-z0-9_.-]{2,80}$/, { message: 'key: lowercase letters, digits, dot, dash or underscore' })
    key: string;

    @ApiProperty({ example: 'Weekly pipeline report', description: 'Display name of the job.' }) @IsString() @MinLength(1) @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'What the job does, for the people who maintain it.' }) @IsOptional() @IsString() @MaxLength(1000)
    description?: string;

    @ApiProperty({ enum: ScheduledJobKind, description: '`CRON` runs on a cron expression, `INTERVAL` every `interval_seconds`, `ONCE` a single time at `run_at`.' }) @IsEnum(ScheduledJobKind)
    kind: ScheduledJobKind;

    @ApiProperty({ required: false, example: '0 9 * * 1', description: 'Cron expression, required for `CRON`. Evaluated in `timezone`.' }) @IsOptional() @IsString() @MaxLength(120)
    cron_expression?: string;

    @ApiProperty({ required: false, example: 3600, description: 'Seconds between runs, required for `INTERVAL` (30 to 2,678,400).' }) @IsOptional() @IsInt() @Min(30) @Max(31 * 86400)
    interval_seconds?: number;

    @ApiProperty({ required: false, example: '2027-01-15T09:00:00Z', description: 'Run time for `ONCE` (ISO 8601). Must be in the future.' }) @IsOptional() @IsDateString()
    run_at?: string;

    @ApiProperty({ required: false, default: 'UTC', example: 'Europe/Athens', description: 'IANA time zone used to evaluate the cron expression.' }) @IsOptional() @IsString() @MaxLength(60)
    timezone?: string;

    @ApiProperty({ example: 'automation.event.publish', description: 'Key of a registered handler that allows user-created jobs (see the job handlers list).' }) @IsString() @MaxLength(120)
    handler: string;

    @ApiProperty({ required: false, example: { event_key: 'schedule.weekly_report' }, description: 'JSON object passed to the handler on every run.' }) @IsOptional() @IsObject()
    payload?: Record<string, unknown>;

    @ApiProperty({ required: false, nullable: true, description: 'Branch the job belongs to (UUID). Members with branch-scoped access only see jobs of their branches and jobs without a branch.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    branch_id?: string | null;

    @ApiProperty({ required: false, default: 3, description: 'Retries after a failed or timed-out run (0–10).' }) @IsOptional() @IsInt() @Min(0) @Max(10)
    max_retries?: number;

    @ApiProperty({ required: false, default: 60, description: 'Delay before the first retry in seconds (5–86400); it doubles with each attempt, up to 6 hours.' }) @IsOptional() @IsInt() @Min(5) @Max(86400)
    retry_backoff_seconds?: number;

    @ApiProperty({ required: false, nullable: true, description: 'Seconds after which a run is stopped and marked `TIMED_OUT` (5–86400). Defaults to 600.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(5) @Max(86400)
    timeout_seconds?: number | null;

    @ApiProperty({ required: false, default: false, description: 'Allow a new run to start while the previous one is still running. When `false`, the new run is recorded as `SKIPPED`.' }) @IsOptional() @IsBoolean()
    allow_overlap?: boolean;

    @ApiProperty({ required: false, default: false, description: 'Intended to run ticks missed during downtime. Stored with the job but not acted on yet: missed ticks are currently skipped.' }) @IsOptional() @IsBoolean()
    catch_up_missed?: boolean;
}

export class UpdateJobDto extends PartialType(CreateJobDto) { }

export class PreviewScheduleDto {
    @ApiProperty({ enum: ScheduledJobKind, description: 'Schedule type to preview.' }) @IsEnum(ScheduledJobKind)
    kind: ScheduledJobKind;

    @ApiProperty({ required: false, example: '0 9 * * 1', description: 'Cron expression, required for `CRON`.' }) @IsOptional() @IsString()
    cron_expression?: string;

    @ApiProperty({ required: false, example: 3600, description: 'Seconds between runs, required for `INTERVAL` (at least 30).' }) @IsOptional() @IsInt()
    interval_seconds?: number;

    @ApiProperty({ required: false, example: '2027-01-15T09:00:00Z', description: 'Run time for `ONCE` (ISO 8601, in the future).' }) @IsOptional() @IsDateString()
    run_at?: string;

    @ApiProperty({ required: false, example: 'Europe/Athens', description: 'IANA time zone for the cron expression. Defaults to `UTC`.' }) @IsOptional() @IsString()
    timezone?: string;
}

const isoDate = z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)), 'ISO 8601 date');

/** Zod twin of CreateJobDto (MCP input; same fields and limits). */
export const CreateJobSchema = z.object({
    key: z.string().regex(/^[a-z0-9][a-z0-9_.-]{2,80}$/, 'key: lowercase letters, digits, dot, dash or underscore').describe('Stable identifier, unique in the organization; cannot change later'),
    name: z.string().min(1).max(160),
    description: z.string().max(1000).optional(),
    kind: z.nativeEnum(ScheduledJobKind).describe('CRON (cron_expression), INTERVAL (interval_seconds) or ONCE (run_at)'),
    cron_expression: z.string().max(120).optional(),
    interval_seconds: z.number().int().min(30).max(31 * 86400).optional(),
    run_at: isoDate.optional().describe('Run time for ONCE (ISO 8601, in the future)'),
    timezone: z.string().max(60).optional().describe('IANA time zone for the cron expression; default UTC'),
    handler: z.string().max(120).describe('Key of a handler with user_creatable: true (automation_jobs_handlers_list)'),
    payload: z.record(z.string(), z.unknown()).optional(),
    branch_id: z.string().uuid().nullable().optional(),
    max_retries: z.number().int().min(0).max(10).optional(),
    retry_backoff_seconds: z.number().int().min(5).max(86400).optional(),
    timeout_seconds: z.number().int().min(5).max(86400).nullable().optional(),
    allow_overlap: z.boolean().optional(),
    catch_up_missed: z.boolean().optional(),
});
export const UpdateJobSchema = CreateJobSchema.partial();

/** Zod twin of PreviewScheduleDto. */
export const PreviewScheduleSchema = z.object({
    kind: z.nativeEnum(ScheduledJobKind),
    cron_expression: z.string().optional(),
    interval_seconds: z.number().int().optional(),
    run_at: isoDate.optional(),
    timezone: z.string().optional(),
});

export const JobQuerySchema =BaseListQuerySchema.extend({
    status: z.nativeEnum(ScheduledJobStatus).optional().describe('Only jobs in this status. `COMPLETED` is a one-off job that has run; `DISABLED` jobs no longer run.'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only jobs of this module.'),
    kind: z.nativeEnum(ScheduledJobKind).optional().describe('Only jobs with this schedule type.'),
});
export type JobQuery = z.infer<typeof JobQuerySchema>;

export const JobRunQuerySchema = BaseListQuerySchema.extend({ status: z.nativeEnum(ScheduledJobRunStatus).optional().describe('Only runs with this outcome.') });
export type JobRunQuery = z.infer<typeof JobRunQuerySchema>;
