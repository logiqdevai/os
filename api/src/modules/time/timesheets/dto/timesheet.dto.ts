import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { TimesheetStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SubmitTimesheetDto {
    @ApiProperty({ example: '2026-11-09', description: 'Any day of the week to submit (`YYYY-MM-DD`).' }) @Matches(DATE) period_start: string;
    @ApiProperty({ required: false, description: 'Note for the approver, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

export class CommentDto {
    @ApiProperty({ required: false, description: 'Optional comment, up to 1,000 characters, kept in the timesheet history.' }) @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

export class RequiredCommentDto {
    @ApiProperty({ description: 'Why the timesheet is rejected (3–1,000 characters). Shown to the member and stored on the rejected entries.' }) @IsString() @MinLength(3) @MaxLength(1000) comment: string;
}

export class BulkTimesheetDto {
    @ApiProperty({ type: [String], description: 'IDs of the timesheets to decide (1–200).' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID('all', { each: true }) ids: string[];
    @ApiProperty({ enum: ['approve', 'reject'], description: 'Decision applied to every timesheet.' }) @IsEnum({ approve: 'approve', reject: 'reject' }) action: 'approve' | 'reject';
    @ApiProperty({ required: false, description: 'Comment for every timesheet. Required when `action` is `reject`.' }) @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

export const TimesheetQuerySchema = BaseListQuerySchema.extend({
    scope: z.enum(['mine', 'team', 'all']).optional().describe('Whose timesheets to list: `mine`, `team` or `all`, capped at your highest `time.entries.read_*` permission. Ignored by the approvals queue.'),
    period_start: z.string().regex(DATE).optional().meta({ description: 'Only the timesheet of the week containing this day (`YYYY-MM-DD`). Ignored by the approvals queue.', example: '2026-11-09' }),
    status: csv(z.nativeEnum(TimesheetStatus)).meta({ description: 'Only timesheets in these statuses, comma-separated. The approvals queue defaults to `SUBMITTED`.', example: 'SUBMITTED,REJECTED' }),
    membership_id: z.string().uuid().optional().describe('Only timesheets of this member (membership ID).'),
    team_id: z.string().uuid().optional().describe('Only timesheets of current members of this team. Ignored by the approvals queue.'),
});
export type TimesheetQuery = z.infer<typeof TimesheetQuerySchema>;

export const WeekQuerySchema = z.object({
    period_start: z.string().regex(DATE).optional().meta({ description: 'Any day of the week to show (`YYYY-MM-DD`). Defaults to today (UTC).', example: '2026-11-09' }),
    membership_id: z.string().uuid().optional().describe('Week view only: the member whose week to show. Defaults to you.'),
    scope: z.enum(['team', 'all']).optional().describe('Team view only: `team` or `all` (default), capped at your read permission.'),
    team_id: z.string().uuid().optional().describe('Team view only: only current members of this team.'),
    status: z.string().optional().meta({ description: 'Team view only: only members whose timesheet has this status, or `NOT_STARTED`.', example: 'NOT_STARTED' }),
});
export type WeekQuery = z.infer<typeof WeekQuerySchema>;

export const SubmitTimesheetSchema = z.object({ period_start: z.string().regex(DATE), comment: z.string().max(1000).optional() });
export const DecideTimesheetSchema = z.object({ id: z.string().uuid(), comment: z.string().max(1000).optional() });
export const RejectTimesheetSchema = z.object({ id: z.string().uuid(), comment: z.string().min(3).max(1000) });
export const BulkTimesheetSchema = z.object({
    ids: z.array(z.string().uuid()).min(1).max(200).describe('Timesheet IDs (1-200).'),
    action: z.enum(['approve', 'reject']),
    comment: z.string().max(1000).optional().describe('Required when action is reject.'),
});
export const ReasonTimesheetSchema = z.object({ id: z.string().uuid(), reason: z.string().min(3).max(1000).describe('Why (3-1,000 characters).') });
