import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { CalendarProvider, CalendarSyncDirection } from 'generated/prisma';
import { z } from 'zod';

export class ConnectCalendarDto {
    @ApiProperty({ enum: CalendarProvider }) @IsEnum(CalendarProvider) provider: CalendarProvider;
    @ApiProperty({ enum: ['personal', 'organization'], description: 'personal: my own account (calendar.sync.manage_own); organization: shared calendars (calendar.sync.manage)' })
    @IsIn(['personal', 'organization']) scope: 'personal' | 'organization';
}

export class UpdateConnectionDto {
    @ApiPropertyOptional({ description: 'Sync on / off for the whole account (default on)' }) @IsOptional() @IsBoolean() sync_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Event reminders travel with events in both directions' }) @IsOptional() @IsBoolean() sync_reminders?: boolean;
    @ApiPropertyOptional({ description: 'Deleting or cancelling a reminder, follow-up or call in the app also removes it from the provider calendar (default on)' }) @IsOptional() @IsBoolean() remove_deleted_reminders?: boolean;
    @ApiPropertyOptional({ type: [String], description: 'Items pushed to the default calendar: attended_events, message_reminders, crm_follow_ups, crm_calls' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) push_sources?: string[];
    @ApiPropertyOptional({ enum: CalendarSyncDirection }) @IsOptional() @IsEnum(CalendarSyncDirection) default_direction?: CalendarSyncDirection;
}

export class UpdateConnectionCalendarDto {
    @ApiPropertyOptional() @IsOptional() @IsBoolean() sync_enabled?: boolean;
    @ApiPropertyOptional({ enum: CalendarSyncDirection }) @IsOptional() @IsEnum(CalendarSyncDirection) direction?: CalendarSyncDirection;
    @ApiPropertyOptional({ description: 'Colleagues see only busy / free for events pulled from this calendar' }) @IsOptional() @IsBoolean() free_busy_only?: boolean;
    @ApiPropertyOptional({ description: 'Default calendar for my reminders, calls, follow-ups and events on other calendars' }) @IsOptional() @IsBoolean() is_default_target?: boolean;
    @ApiPropertyOptional({ nullable: true, description: 'App calendar linked to this remote calendar (re-links and re-syncs)' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() calendar_id?: string | null;
}

/** Zod twins for MCP tools. */
export const ConnectCalendarSchema = z.object({ provider: z.nativeEnum(CalendarProvider), scope: z.enum(['personal', 'organization']).default('personal') });
export const UpdateConnectionSchema = z.object({
    id: z.string().uuid(),
    sync_enabled: z.boolean().optional(),
    sync_reminders: z.boolean().optional(),
    remove_deleted_reminders: z.boolean().optional(),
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
