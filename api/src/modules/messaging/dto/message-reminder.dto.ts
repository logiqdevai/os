import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { z } from 'zod';

export const REMINDER_PRESETS = ['later_today', 'tomorrow', 'next_week'] as const;

export class CreateMessageReminderDto {
    @ApiPropertyOptional({ enum: REMINDER_PRESETS, description: 'Preset time in your time zone: `later_today` (in 3 hours), `tomorrow` (09:00) or `next_week` (Monday 09:00). Give either a preset or `remind_at`.' })
    @IsOptional() @IsIn(REMINDER_PRESETS as unknown as string[]) preset?: (typeof REMINDER_PRESETS)[number];
    @ApiPropertyOptional({ format: 'date-time', description: 'Exact reminder time (ISO 8601), in the future. Required when no `preset` is given.', example: '2027-01-15T09:00:00Z' }) @ValidateIf((o) => !o.preset) @IsDateString() remind_at?: string;
    @ApiPropertyOptional({ maxLength: 300, description: 'Note shown in the reminder notification, up to 300 characters.' }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class UpdateMessageReminderDto {
    @ApiPropertyOptional({ enum: REMINDER_PRESETS, description: 'Move the reminder to a preset time in your time zone: `later_today` (in 3 hours), `tomorrow` (09:00) or `next_week` (Monday 09:00).' }) @IsOptional() @IsIn(REMINDER_PRESETS as unknown as string[]) preset?: (typeof REMINDER_PRESETS)[number];
    @ApiPropertyOptional({ format: 'date-time', description: 'Move the reminder to this time (ISO 8601), in the future.', example: '2027-01-15T09:00:00Z' }) @IsOptional() @IsDateString() remind_at?: string;
    @ApiPropertyOptional({ maxLength: 300, nullable: true, description: 'New note, up to 300 characters; `null` clears it.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(300) note?: string | null;
}

export class ListMessageRemindersQuery {
    @ApiPropertyOptional({ enum: ['open', 'completed', 'all'], default: 'open', description: '`open`: pending, snoozed and triggered reminders; `completed`: done ones; `all`: everything except cancelled.' }) @IsOptional() @IsIn(['open', 'completed', 'all']) status?: 'open' | 'completed' | 'all' = 'open';
    @ApiPropertyOptional({ description: 'Only reminders on this message (UUID).' }) @IsOptional() @IsUUID() message_id?: string;
}

/** Zod twins for MCP tools. */
export const CreateMessageReminderSchema = z.object({
    message_id: z.string().uuid(),
    preset: z.enum(REMINDER_PRESETS).optional(),
    remind_at: z.string().datetime({ offset: true }).optional(),
    note: z.string().max(300).optional(),
});
export const UpdateMessageReminderSchema = z.object({
    preset: z.enum(REMINDER_PRESETS).optional().describe('Move to later_today (in 3 hours), tomorrow (09:00) or next_week (Monday 09:00), in my time zone.'),
    remind_at: z.string().datetime({ offset: true }).optional().describe('Move to this time (in the future).'),
    note: z.string().max(300).nullable().optional().describe('New note; null clears it.'),
});
export const ListMessageRemindersSchema = z.object({ status: z.enum(['open', 'completed', 'all']).default('open'), message_id: z.string().uuid().optional() });
