import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { CalendarProvider, CalendarSyncDirection } from 'generated/prisma';
import { z } from 'zod';

export class ConnectCalendarDto {
    @ApiProperty({ enum: CalendarProvider, description: 'Calendar provider to connect.' }) @IsEnum(CalendarProvider) provider: CalendarProvider;
    @ApiProperty({ enum: ['personal', 'organization'], description: '`personal` connects your own account; `organization` connects shared calendars for the whole organization and needs permission to manage organization calendar sync.' })
    @IsIn(['personal', 'organization']) scope: 'personal' | 'organization';
}

export class UpdateConnectionDto {
    @ApiPropertyOptional({ description: 'Sync on or off for the whole account. On by default.' }) @IsOptional() @IsBoolean() sync_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Event reminders travel with events in both directions.' }) @IsOptional() @IsBoolean() sync_reminders?: boolean;
    @ApiPropertyOptional({ type: [String], description: 'Items pushed to your default calendar: `attended_events`, `message_reminders`, `crm_follow_ups`, `crm_calls`. Replaces the list.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) push_sources?: string[];
    @ApiPropertyOptional({ enum: CalendarSyncDirection, description: 'Sync direction given to writable calendars found on the account later.' }) @IsOptional() @IsEnum(CalendarSyncDirection) default_direction?: CalendarSyncDirection;
}

export class UpdateConnectionCalendarDto {
    @ApiPropertyOptional({ description: 'Sync this remote calendar. Turning it off removes the copies the app pushed there and the events pulled from it.' }) @IsOptional() @IsBoolean() sync_enabled?: boolean;
    @ApiPropertyOptional({ enum: CalendarSyncDirection, description: '`TWO_WAY`, `PULL_ONLY` (show it in the app) or `PUSH_ONLY`. Read-only remote calendars can only be `PULL_ONLY`.' }) @IsOptional() @IsEnum(CalendarSyncDirection) direction?: CalendarSyncDirection;
    @ApiPropertyOptional({ description: 'Colleagues see only busy time for events pulled from this calendar.' }) @IsOptional() @IsBoolean() free_busy_only?: boolean;
    @ApiPropertyOptional({ description: 'Use this calendar as the default for your pushed reminders, calls, follow-ups and events from other calendars. Personal connections only.' }) @IsOptional() @IsBoolean() is_default_target?: boolean;
    @ApiPropertyOptional({ nullable: true, description: 'App calendar this remote calendar is linked to. Changing it relinks the calendar and syncs it again from scratch.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() calendar_id?: string | null;
}

/** Zod twins for MCP tools. */
export const ConnectCalendarSchema = z.object({ provider: z.nativeEnum(CalendarProvider), scope: z.enum(['personal', 'organization']).default('personal') });
export const UpdateConnectionSchema = z.object({
    id: z.string().uuid(),
    sync_enabled: z.boolean().optional(),
    sync_reminders: z.boolean().optional(),
    push_sources: z.array(z.string().max(60)).max(20).optional(),
    default_direction: z.nativeEnum(CalendarSyncDirection).optional(),
});
export const UpdateConnectionCalendarSchema = z.object({
    id: z.string().uuid(),
    calendar_row_id: z.string().uuid(),
    sync_enabled: z.boolean().optional(),
    direction: z.nativeEnum(CalendarSyncDirection).optional(),
    free_busy_only: z.boolean().optional(),
    is_default_target: z.boolean().optional(),
});
