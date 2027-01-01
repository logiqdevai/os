import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { CalendarAvailabilityOverrideKind, CalendarResourceKind } from 'generated/prisma';
import { z } from 'zod';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

export class AvailabilityRuleDto {
    @ApiProperty({ description: 'Day of the week: 0 = Sunday to 6 = Saturday.' }) @IsInt() @Min(0) @Max(6) weekday: number;
    @ApiProperty({ example: '09:00', description: 'Window start, `HH:MM` in the schedule\'s time zone.' }) @Matches(HHMM, { message: 'Use HH:MM' }) start_time: string;
    @ApiProperty({ example: '17:00', description: 'Window end, `HH:MM`, after the start. `24:00` ends at midnight.' }) @Matches(HHMM, { message: 'Use HH:MM' }) end_time: string;
}

export class AvailabilityOverrideDto {
    @ApiProperty({ example: '2026-12-24', description: 'Date the override applies to.' }) @IsDateString() date: string;
    @ApiPropertyOptional({ enum: CalendarAvailabilityOverrideKind, description: '`UNAVAILABLE` (default) blocks the date or the given hours; `AVAILABLE` adds working hours on that date, on top of the weekly windows.' }) @IsOptional() @IsEnum(CalendarAvailabilityOverrideKind) kind?: CalendarAvailabilityOverrideKind;
    @ApiPropertyOptional({ nullable: true, description: 'Override start, `HH:MM`. Leave out with `end_time` to cover the whole day.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(HHMM) start_time?: string | null;
    @ApiPropertyOptional({ nullable: true, description: 'Override end, `HH:MM`.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(HHMM) end_time?: string | null;
    @ApiPropertyOptional({ description: 'Note such as a holiday or appointment.' }) @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class CreateAvailabilityScheduleDto {
    @ApiProperty({ example: 'Working hours', description: 'Schedule name.' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ example: 'Europe/Athens', description: 'IANA time zone the windows are in.' }) @IsString() @MaxLength(64) timezone: string;
    @ApiPropertyOptional({ description: 'Make this your default schedule. Your first schedule is the default automatically.' }) @IsOptional() @IsBoolean() is_default?: boolean;
    @ApiPropertyOptional({ description: 'Remove company and branch holidays (from People) from your working hours in free/busy, slot suggestions and booking links. Half-day holidays free the afternoon. Default `true`.' }) @IsOptional() @IsBoolean() honor_holidays?: boolean;
    @ApiPropertyOptional({ description: 'Remove your approved leave (from People, half days included) from your working hours in free/busy, slot suggestions and booking links. Default `true`.' }) @IsOptional() @IsBoolean() honor_leave?: boolean;
    @ApiProperty({ type: [AvailabilityRuleDto], description: 'Weekly working windows, up to 70. Windows on the same day must not overlap.' }) @IsArray() @ArrayMaxSize(70) @ValidateNested({ each: true }) @Type(() => AvailabilityRuleDto) rules: AvailabilityRuleDto[];
    @ApiPropertyOptional({ type: [AvailabilityOverrideDto], description: 'Date-specific changes, up to 366.' }) @IsOptional() @IsArray() @ArrayMaxSize(366) @ValidateNested({ each: true }) @Type(() => AvailabilityOverrideDto) overrides?: AvailabilityOverrideDto[];
}

export class UpdateAvailabilityScheduleDto extends PartialType(CreateAvailabilityScheduleDto) { }

export class CreateResourceDto {
    @ApiProperty({ example: 'Aegean room', description: 'Resource name.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ enum: CalendarResourceKind, description: 'Kind of resource. Default `ROOM`.' }) @IsOptional() @IsEnum(CalendarResourceKind) kind?: CalendarResourceKind;
    @ApiPropertyOptional({ example: 'ATH-1', description: 'Short code, unique in your organization.' }) @IsOptional() @IsString() @MaxLength(30) code?: string;
    @ApiPropertyOptional({ description: 'Details such as equipment in the room.' }) @IsOptional() @IsString() @MaxLength(1000) description?: string;
    @ApiPropertyOptional({ description: 'Number of people it holds.' }) @IsOptional() @IsInt() @Min(1) @Max(10000) capacity?: number;
    @ApiPropertyOptional({ description: 'Where to find it.' }) @IsOptional() @IsString() @MaxLength(200) location?: string;
    @ApiPropertyOptional({ description: 'Color token: `info`, `success`, `warning`, `danger`, `violet` or `neutral`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiPropertyOptional({ description: 'Bookings start as requests that a resource manager approves or declines. Default `false`.' }) @IsOptional() @IsBoolean() requires_approval?: boolean;
    @ApiPropertyOptional({ nullable: true, description: 'Branch the resource belongs to. `null` clears it.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() branch_id?: string | null;
}

export class UpdateResourceDto extends PartialType(CreateResourceDto) { }

const csvUuids = z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().uuid()).min(1).max(30));

export const FreeBusyQuerySchema = z.object({
    membership_ids: csvUuids.meta({ description: 'Comma-separated membership IDs, 1 to 30.' }),
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset), inclusive.', example: '2027-01-11T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset), exclusive. At most 62 days after `from`.', example: '2027-01-16T00:00:00Z' }),
});
export type FreeBusyQuery = z.infer<typeof FreeBusyQuerySchema>;

export const SuggestQuerySchema = FreeBusyQuerySchema.extend({
    duration: z.coerce.number().int().min(5).max(480).optional().default(30).meta({ description: 'Meeting length in minutes, 5 to 480. Default 30.' }),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10).meta({ description: 'Maximum number of slots to return, 1 to 50. Default 10.' }),
});
export type SuggestQuery = z.infer<typeof SuggestQuerySchema>;

export const ResourceQuerySchema = z.object({
    kind: z.nativeEnum(CalendarResourceKind).optional().meta({ description: 'Only resources of this kind.' }),
    search: z.string().trim().max(120).optional().meta({ description: 'Text to find in the name or location.' }),
    archived: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().meta({ description: '`true` lists archived resources instead of active ones. Default `false`.' }),
});
export type ResourceQuery = z.infer<typeof ResourceQuerySchema>;

/** Zod twins of the schedule and resource DTOs for MCP tools (same fields and limits). */
const hhmm = z.string().regex(HHMM, 'Use HH:MM');
export const CreateAvailabilityScheduleSchema = z.object({
    name: z.string().min(1).max(80),
    timezone: z.string().max(64).describe('IANA time zone the windows are in, e.g. Europe/Athens.'),
    is_default: z.boolean().optional().describe('Make this your default schedule. Your first schedule is the default automatically.'),
    honor_holidays: z.boolean().optional().describe('Remove company and branch holidays from your working hours. Default true.'),
    honor_leave: z.boolean().optional().describe('Remove your approved leave from your working hours. Default true.'),
    rules: z.array(z.object({
        weekday: z.number().int().min(0).max(6).describe('0 = Sunday to 6 = Saturday.'),
        start_time: hhmm,
        end_time: hhmm.describe('HH:MM after the start; 24:00 ends at midnight.'),
    })).max(70).describe('Weekly working windows, up to 70. Windows on the same day must not overlap.'),
    overrides: z.array(z.object({
        date: z.string().date().describe('YYYY-MM-DD.'),
        kind: z.nativeEnum(CalendarAvailabilityOverrideKind).optional().describe('UNAVAILABLE (default) blocks the date or the given hours; AVAILABLE adds working hours that date.'),
        start_time: hhmm.nullable().optional().describe('Leave out with end_time to cover the whole day.'),
        end_time: hhmm.nullable().optional(),
        reason: z.string().max(200).optional(),
    })).max(366).optional().describe('Date-specific changes, up to 366.'),
});
export const UpdateAvailabilityScheduleSchema = CreateAvailabilityScheduleSchema.partial().extend({ id: z.string().uuid() });

export const CreateResourceSchema = z.object({
    name: z.string().min(1).max(120),
    kind: z.nativeEnum(CalendarResourceKind).optional().describe('Default ROOM.'),
    code: z.string().max(30).optional().describe('Short code, unique in the organization.'),
    description: z.string().max(1000).optional(),
    capacity: z.number().int().min(1).max(10000).optional(),
    location: z.string().max(200).optional(),
    color: z.string().max(20).optional().describe('info, success, warning, danger, violet or neutral.'),
    requires_approval: z.boolean().optional().describe('Bookings start as requests that a resource manager approves. Default false.'),
    branch_id: z.string().uuid().nullable().optional().describe('Branch the resource belongs to; null clears it.'),
});
export const UpdateResourceSchema = CreateResourceSchema.partial().extend({ id: z.string().uuid() });
