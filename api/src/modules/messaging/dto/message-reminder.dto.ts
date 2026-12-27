import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { z } from 'zod';

export const REMINDER_PRESETS = ['later_today', 'tomorrow', 'next_week'] as const;

export class CreateMessageReminderDto {
    @ApiPropertyOptional({ enum: REMINDER_PRESETS, description: 'later_today (+3 h), tomorrow 09:00, next_week (Monday 09:00) in my time zone; or give remind_at' })
    @IsOptional() @IsIn(REMINDER_PRESETS as unknown as string[]) preset?: (typeof REMINDER_PRESETS)[number];
    @ApiPropertyOptional({ format: 'date-time' }) @ValidateIf((o) => !o.preset) @IsDateString() remind_at?: string;
    @ApiPropertyOptional({ maxLength: 300 }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class UpdateMessageReminderDto {
    @ApiPropertyOptional({ enum: REMINDER_PRESETS }) @IsOptional() @IsIn(REMINDER_PRESETS as unknown as string[]) preset?: (typeof REMINDER_PRESETS)[number];
    @ApiPropertyOptional({ format: 'date-time' }) @IsOptional() @IsDateString() remind_at?: string;
    @ApiPropertyOptional({ maxLength: 300, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) note?: string | null;
}

export class ListMessageRemindersQuery {
    @ApiPropertyOptional({ enum: ['open', 'completed', 'all'], default: 'open' }) @IsOptional() @IsIn(['open', 'completed', 'all']) status?: 'open' | 'completed' | 'all' = 'open';
    @ApiPropertyOptional() @IsOptional() @IsUUID() message_id?: string;
}

/** Zod twins for MCP tools. */
export const CreateMessageReminderSchema = z.object({
    message_id: z.string().uuid(),
    preset: z.enum(REMINDER_PRESETS).optional(),
    remind_at: z.string().datetime({ offset: true }).optional(),
    note: z.string().max(300).optional(),
});
export const ListMessageRemindersSchema = z.object({ status: z.enum(['open', 'completed', 'all']).default('open'), message_id: z.string().uuid().optional() });
