import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { z } from 'zod';

export class StartTimerDto {
    @ApiProperty({ description: 'Project the time is for. Set automatically from `task_id` or `ticket_id` when those have a project.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() project_id?: string | null;
    @ApiProperty({ description: 'Task the time is for.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() task_id?: string | null;
    @ApiProperty({ description: 'Support ticket the time is for. Merged tickets are refused.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() ticket_id?: string | null;
    @ApiProperty({ description: 'Activity type of the time.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() activity_type_id?: string | null;
    @ApiProperty({ description: 'What you are working on, up to 2,000 characters.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(2000) description?: string | null;
    @ApiProperty({ description: 'Billability of the entry created on stop. `null` or omitted uses the usual default (activity type, project, organization).', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsBoolean() is_billable?: boolean | null;
    @ApiProperty({ description: 'When a timer is already running, stop it (saving it as an entry) and start this one instead of answering `409` `timer_running`.', required: false }) @IsOptional() @IsBoolean() stop_current?: boolean;
    @ApiProperty({ description: 'Label of the device or client that started the timer, up to 80 characters. Defaults to the access channel.', required: false }) @IsOptional() @IsString() @MaxLength(80) device?: string;
}

export class UpdateTimerDto {
    @ApiProperty({ description: 'Project the time is for. Not derived from the task or ticket on update, so send it together with them.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() project_id?: string | null;
    @ApiProperty({ description: 'Task the time is for.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() task_id?: string | null;
    @ApiProperty({ description: 'Support ticket the time is for. A merged ticket makes the stop fail with `ticket_merged`.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() ticket_id?: string | null;
    @ApiProperty({ description: 'Activity type of the time.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() activity_type_id?: string | null;
    @ApiProperty({ description: 'What you are working on, up to 2,000 characters.', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(2000) description?: string | null;
    @ApiProperty({ description: 'Billability of the entry created on stop. `null` or omitted uses the usual default (activity type, project, organization).', required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsBoolean() is_billable?: boolean | null;
}

export const StartTimerSchema = z.object({
    project_id: z.string().uuid().nullable().optional(),
    task_id: z.string().uuid().nullable().optional(),
    ticket_id: z.string().uuid().nullable().optional(),
    activity_type_id: z.string().uuid().nullable().optional(),
    description: z.string().max(2000).nullable().optional(),
    is_billable: z.boolean().nullable().optional(),
    stop_current: z.boolean().optional(),
});

export const UpdateTimerSchema = StartTimerSchema.omit({ stop_current: true }).extend({ id: z.string().uuid() });
