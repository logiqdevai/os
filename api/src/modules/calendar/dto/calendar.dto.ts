import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested,
} from 'class-validator';
import { CalendarEventVisibility, CalendarKind, CalendarReminderMethod, CalendarShareRole } from 'generated/prisma';
import { z } from 'zod';

/** Kinds created from this screen; PERSONAL needs only calendar.events.create, the others calendar.calendars.manage. EXTERNAL / RESOURCE are created by sync / resources. */
export const CREATABLE_KINDS = [CalendarKind.PERSONAL, CalendarKind.TEAM, CalendarKind.PROJECT, CalendarKind.CUSTOMER, CalendarKind.BRANCH, CalendarKind.ORGANIZATION] as const;

export class CreateCalendarDto {
    @ApiProperty({ enum: CREATABLE_KINDS, description: 'Kind of calendar. `PERSONAL` needs only permission to create events; the other kinds need permission to manage calendars. Cannot change later.' }) @IsIn(CREATABLE_KINDS as unknown as string[]) kind: CalendarKind;
    @ApiProperty({ example: 'Web team', description: 'Calendar name.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ description: 'What the calendar is for.' }) @IsOptional() @IsString() @MaxLength(1000) description?: string;
    @ApiPropertyOptional({ description: 'Color token: `info`, `success`, `warning`, `danger`, `violet` or `neutral`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiPropertyOptional({ example: 'Europe/Athens', description: 'IANA time zone for events created on this calendar.' }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
    @ApiPropertyOptional({ description: 'Team the calendar belongs to. Required for `TEAM`.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiPropertyOptional({ description: 'Project the calendar belongs to. Required for `PROJECT`.' }) @IsOptional() @IsUUID() project_id?: string;
    @ApiPropertyOptional({ description: 'Customer (CRM company) the calendar belongs to. Required for `CUSTOMER`.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiPropertyOptional({ description: 'Branch the calendar belongs to. Required for `BRANCH`.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiPropertyOptional({ enum: CalendarEventVisibility, description: 'Visibility given to new events on this calendar when neither the request nor the event type sets one.' }) @IsOptional() @IsEnum(CalendarEventVisibility) default_visibility?: CalendarEventVisibility;
    @ApiPropertyOptional({ description: 'Readers see only busy time for this calendar\'s events, never titles or details.' }) @IsOptional() @IsBoolean() free_busy_only?: boolean;
}

export class UpdateCalendarDto extends PartialType(CreateCalendarDto) { }

export class ShareCalendarDto {
    @ApiPropertyOptional({ description: 'Member to share with. Send exactly one of `membership_id` and `team_id`.' }) @IsOptional() @IsUUID() membership_id?: string;
    @ApiPropertyOptional({ description: 'Team to share with; every current member of the team gets the role.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiProperty({ enum: CalendarShareRole, description: '`FREE_BUSY` shows times only, `READ` shows details, `WRITE` also adds and edits events, `MANAGE` also changes settings and sharing.' }) @IsEnum(CalendarShareRole) role: CalendarShareRole;
    @ApiPropertyOptional({ nullable: true, example: '2027-03-31T00:00:00Z', description: 'When the share ends (ISO 8601). `null` or left out: never.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() expires_at?: string | null;
}

export class ReminderDefaultDto {
    @ApiProperty({ example: 10, description: 'Minutes before the start, from 0 to 40320 (4 weeks).' }) @IsInt() @Min(0) @Max(40320) minutes_before: number;
    @ApiPropertyOptional({ enum: CalendarReminderMethod, description: 'How to remind. Default `NOTIFICATION`.' }) @IsOptional() @IsEnum(CalendarReminderMethod) method?: CalendarReminderMethod;
}

export class CreateEventTypeDto {
    @ApiProperty({ example: 'Workshop', description: 'Event type name.' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiPropertyOptional({ example: 'workshop', description: 'Unique slug in your organization: lowercase letters, digits and dashes. Derived from the name when left out.' }) @IsOptional() @Matches(/^[a-z0-9][a-z0-9-]{1,59}$/, { message: 'Lowercase letters, digits and dashes' }) slug?: string;
    @ApiPropertyOptional({ description: 'What the event type is used for.' }) @IsOptional() @IsString() @MaxLength(500) description?: string;
    @ApiPropertyOptional({ description: 'Color token: `info`, `success`, `warning`, `danger`, `violet` or `neutral`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiPropertyOptional({ description: 'Suggested length of new events of this type, 5 to 1440 minutes.' }) @IsOptional() @IsInt() @Min(5) @Max(1440) default_duration_minutes?: number;
    @ApiPropertyOptional({ enum: CalendarEventVisibility, description: 'Visibility given to new events of this type when the request leaves it out.' }) @IsOptional() @IsEnum(CalendarEventVisibility) default_visibility?: CalendarEventVisibility;
    @ApiPropertyOptional({ description: 'Whether events of this type block time by default. Default `true`.' }) @IsOptional() @IsBoolean() shows_as_busy?: boolean;
    @ApiPropertyOptional({ description: 'Marks events of this type as meetings with customers.' }) @IsOptional() @IsBoolean() is_customer_facing?: boolean;
    @ApiPropertyOptional({ type: [ReminderDefaultDto], description: 'Reminders given to new events of this type when the request has none, up to 5.' }) @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => ReminderDefaultDto) default_reminders?: ReminderDefaultDto[];
}

export class UpdateEventTypeDto extends PartialType(CreateEventTypeDto) { }

export class UpdateCalendarPreferenceDto {
    @ApiPropertyOptional({ nullable: true, description: 'Calendar new events go to by default; must be one you can write to. `null` resets to your personal calendar.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() default_calendar_id?: string | null;
    @ApiPropertyOptional({ nullable: true, example: 'Europe/Athens', description: 'Your IANA time zone for the calendar. `null` falls back to your profile, then the organization.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(64) timezone?: string | null;
    @ApiPropertyOptional({ enum: ['day', 'week', 'month', 'agenda'], description: 'View the calendar opens in.' }) @IsOptional() @IsIn(['day', 'week', 'month', 'agenda']) default_view?: string;
    @ApiPropertyOptional({ nullable: true, description: 'First day of the week: 0 = Sunday to 6 = Saturday. `null` resets to Monday.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(6) week_start?: number | null;
    @ApiPropertyOptional({ description: 'Show Saturday and Sunday in week views.' }) @IsOptional() @IsBoolean() show_weekends?: boolean;
    @ApiPropertyOptional({ description: 'Show events you declined.' }) @IsOptional() @IsBoolean() show_declined_events?: boolean;
    @ApiPropertyOptional({ description: 'Default length of new events in minutes, 5 to 480.' }) @IsOptional() @IsInt() @Min(5) @Max(480) default_event_duration?: number;
    @ApiPropertyOptional({ type: [ReminderDefaultDto], description: 'Your default reminders for new events, up to 5.' }) @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => ReminderDefaultDto) default_reminders?: ReminderDefaultDto[];
    @ApiPropertyOptional({ type: [String], description: 'Calendars shown on top of your own in your calendar views, up to 50.' }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true }) overlay_calendar_ids?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Optional calendar sources to add to your calendar, by key from the calendar sources list. Events and reminders are always on.' })
    @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(60, { each: true }) calendar_sources?: string[];
    @ApiPropertyOptional({ nullable: true, description: 'Your availability schedule used for free/busy and suggestions. `null` uses your default schedule.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() availability_schedule_id?: string | null;
}

export const CalendarListQuerySchema = z.object({
    kind: z.nativeEnum(CalendarKind).optional().meta({ description: 'Only calendars of this kind.' }),
    search: z.string().trim().max(120).optional().meta({ description: 'Text to find in the calendar name.' }),
    archived: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().meta({ description: '`true` lists archived calendars instead of active ones. Default `false`.' }),
});
export type CalendarListQuery = z.infer<typeof CalendarListQuerySchema>;

export const PeopleQuerySchema = z.object({
    search: z.string().trim().max(120).optional().meta({ description: 'Text to find in the member\'s name or email.' }),
    team_id: z.string().uuid().optional().meta({ description: 'Only current members of this team.' }),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50).meta({ description: 'Maximum number of members to return, 1 to 100. Default 50.' }),
});
export type PeopleQuery = z.infer<typeof PeopleQuerySchema>;

/** Zod twins of the calendar, share, event type and preference DTOs for MCP tools (same fields and limits). */
const reminderDefault = z.object({
    minutes_before: z.number().int().min(0).max(40320),
    method: z.nativeEnum(CalendarReminderMethod).optional().describe('Default NOTIFICATION.'),
});
export const CreateCalendarSchema = z.object({
    kind: z.enum(CREATABLE_KINDS).describe('PERSONAL needs only calendar.events.create; the other kinds need calendar.calendars.manage. Cannot change later.'),
    name: z.string().min(1).max(120),
    description: z.string().max(1000).optional(),
    color: z.string().max(20).optional().describe('info, success, warning, danger, violet or neutral.'),
    timezone: z.string().max(64).optional(),
    team_id: z.string().uuid().optional().describe('Required for TEAM.'),
    project_id: z.string().uuid().optional().describe('Required for PROJECT.'),
    company_id: z.string().uuid().optional().describe('Required for CUSTOMER.'),
    branch_id: z.string().uuid().optional().describe('Required for BRANCH.'),
    default_visibility: z.nativeEnum(CalendarEventVisibility).optional(),
    free_busy_only: z.boolean().optional().describe('Readers see only busy time, never titles or details.'),
});
export const UpdateCalendarSchema = CreateCalendarSchema.partial().extend({ id: z.string().uuid() });

export const ShareCalendarSchema = z.object({
    id: z.string().uuid().describe('Calendar ID.'),
    membership_id: z.string().uuid().optional().describe('Member to share with. Send exactly one of membership_id and team_id.'),
    team_id: z.string().uuid().optional().describe('Team to share with.'),
    role: z.nativeEnum(CalendarShareRole).describe('FREE_BUSY (times only), READ, WRITE (add and edit events) or MANAGE (also settings and sharing).'),
    expires_at: z.string().datetime({ offset: true }).nullable().optional().describe('When the share ends; null or left out: never.'),
});

export const CreateEventTypeSchema = z.object({
    name: z.string().min(1).max(80),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/).optional().describe('Derived from the name when left out.'),
    description: z.string().max(500).optional(),
    color: z.string().max(20).optional(),
    default_duration_minutes: z.number().int().min(5).max(1440).optional(),
    default_visibility: z.nativeEnum(CalendarEventVisibility).optional(),
    shows_as_busy: z.boolean().optional().describe('Default true.'),
    is_customer_facing: z.boolean().optional(),
    default_reminders: z.array(reminderDefault).max(5).optional(),
});
export const UpdateEventTypeSchema = CreateEventTypeSchema.partial().extend({ id: z.string().uuid() });

export const UpdateCalendarPreferenceSchema = z.object({
    default_calendar_id: z.string().uuid().nullable().optional().describe('Calendar new events go to; null resets to your personal calendar.'),
    timezone: z.string().max(64).nullable().optional().describe('IANA time zone; null falls back to your profile, then the organization.'),
    default_view: z.enum(['day', 'week', 'month', 'agenda']).optional(),
    week_start: z.number().int().min(0).max(6).nullable().optional().describe('0 = Sunday to 6 = Saturday; null resets to Monday.'),
    show_weekends: z.boolean().optional(),
    show_declined_events: z.boolean().optional(),
    default_event_duration: z.number().int().min(5).max(480).optional(),
    default_reminders: z.array(reminderDefault).max(5).optional(),
    overlay_calendar_ids: z.array(z.string().uuid()).max(50).optional(),
    calendar_sources: z.array(z.string().max(60)).max(50).optional().describe('Optional source keys from calendar_sources_read.'),
    availability_schedule_id: z.string().uuid().nullable().optional().describe('null uses your default schedule.'),
});
