import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUrl, IsUUID, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { CalendarAttendeeResponse, CalendarAttendeeRole, CalendarEventStatus, CalendarEventVisibility, CalendarReminderMethod } from 'generated/prisma';
import { z } from 'zod';

export class RecurrenceDto {
    @ApiProperty({ enum: ['DAILY', 'WEEKLY', 'MONTHLY'], description: 'How often the event repeats.' }) @IsIn(['DAILY', 'WEEKLY', 'MONTHLY']) freq: 'DAILY' | 'WEEKLY' | 'MONTHLY';
    @ApiPropertyOptional({ default: 1, description: 'Repeat every N days, weeks or months. Default 1.' }) @IsOptional() @IsInt() @Min(1) @Max(99) interval?: number;
    @ApiPropertyOptional({ description: 'Stop after this many occurrences (1 to 730). Leave out or `null`, together with `until`, to repeat without end.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(730) count?: number | null;
    @ApiPropertyOptional({ example: '2027-06-30', description: 'Last day an occurrence may start on (ISO 8601).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() until?: string | null;
    @ApiPropertyOptional({ type: [Number], description: 'For weekly events, the weekdays it falls on: 0 = Sunday to 6 = Saturday.' })
    @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) byday?: number[];
}

export class EventAttendeeInputDto {
    @ApiPropertyOptional({ description: 'Membership ID of a colleague to invite. Invited members are notified.' }) @IsOptional() @IsUUID() membership_id?: string;
    @ApiPropertyOptional({ description: 'Email of an external guest, used when `membership_id` is not set.' }) @IsOptional() @IsEmail() email?: string;
    @ApiPropertyOptional({ description: 'Display name of an external guest.' }) @IsOptional() @IsString() @MaxLength(120) name?: string;
    @ApiPropertyOptional({ enum: CalendarAttendeeRole, description: 'Attendee role: `REQUIRED`, `OPTIONAL` or `INFORMATIONAL`.' }) @IsOptional() @IsEnum(CalendarAttendeeRole) role?: CalendarAttendeeRole;
}

export class EventReminderInputDto {
    @ApiProperty({ example: 10, description: 'Minutes before the start to remind, from 0 to 40320 (4 weeks).' }) @IsInt() @Min(0) @Max(40320) minutes_before: number;
    @ApiPropertyOptional({ enum: CalendarReminderMethod, description: 'How to remind. Default `NOTIFICATION`.' }) @IsOptional() @IsEnum(CalendarReminderMethod) method?: CalendarReminderMethod;
}

export class CreateCalendarEventDto {
    @ApiPropertyOptional({ description: 'Calendar to create the event on. Defaults to your personal calendar.' }) @IsOptional() @IsUUID() calendar_id?: string;
    @ApiPropertyOptional({ description: 'Create the event on this member\'s personal calendar instead, with the member as organizer. Needs a `WRITE` share on that calendar or permission to manage events. Ignored when `calendar_id` is set.' })
    @IsOptional() @IsUUID() for_membership_id?: string;
    @ApiPropertyOptional({ description: 'Event type. Its default visibility, busy status and reminders apply when you leave them out.' }) @IsOptional() @IsUUID() event_type_id?: string;
    @ApiPropertyOptional({ example: 'Design review', description: 'Title. An empty title is saved as "(No title)".' }) @IsOptional() @IsString() @MaxLength(300) title?: string;
    @ApiPropertyOptional({ description: 'Description, up to 20000 characters.' }) @IsOptional() @IsString() @MaxLength(20000) description?: string;
    @ApiPropertyOptional({ enum: [CalendarEventStatus.CONFIRMED, CalendarEventStatus.TENTATIVE], description: 'Initial status: `CONFIRMED` (default) or `TENTATIVE`.' }) @IsOptional() @IsIn([CalendarEventStatus.CONFIRMED, CalendarEventStatus.TENTATIVE]) status?: CalendarEventStatus;
    @ApiProperty({ example: '2027-01-12T10:00:00+02:00', description: 'Start (ISO 8601). For all-day events, the start of the first day.' }) @IsDateString() starts_at: string;
    @ApiProperty({ example: '2027-01-12T11:00:00+02:00', description: 'End (ISO 8601), after the start.' }) @IsDateString() ends_at: string;
    @ApiPropertyOptional({ description: 'All-day event. Default `false`.' }) @IsOptional() @IsBoolean() all_day?: boolean;
    @ApiPropertyOptional({ example: 'Europe/Athens', description: 'IANA time zone the event is planned in; recurrence follows it. Defaults to the calendar\'s time zone, else yours.' }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
    @ApiPropertyOptional({ type: RecurrenceDto, nullable: true, description: 'Repeat rule. Leave out or `null` for a one-off event.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @ValidateNested() @Type(() => RecurrenceDto) recurrence?: RecurrenceDto | null;
    @ApiPropertyOptional({ enum: CalendarEventVisibility, description: 'Who sees the details. Defaults to the event type\'s default visibility, else the calendar\'s.' }) @IsOptional() @IsEnum(CalendarEventVisibility) visibility?: CalendarEventVisibility;
    @ApiPropertyOptional({ description: 'Whether the event blocks time in free/busy and booking slots. Defaults to the event type setting, else `true`.' }) @IsOptional() @IsBoolean() shows_as_busy?: boolean;
    @ApiPropertyOptional({ description: 'Place, address or room description.' }) @IsOptional() @IsString() @MaxLength(500) location?: string;
    @ApiPropertyOptional({ example: 'https://meet.example.com/abc-defg', description: 'Link to an existing video meeting. An empty string clears it. Ignored when `conferencing` is set.' }) @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsUrl({ require_protocol: true }) meeting_url?: string;
    @ApiPropertyOptional({ enum: ['GOOGLE_MEET', 'MICROSOFT_TEAMS'], nullable: true, description: 'Create a Google Meet or Microsoft Teams link through the organizer\'s connected calendar when the event is saved; check what is available with the conferencing endpoint of calendar connections. `null` removes the request.' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn(['GOOGLE_MEET', 'MICROSOFT_TEAMS']) conferencing?: 'GOOGLE_MEET' | 'MICROSOFT_TEAMS' | null;
    @ApiPropertyOptional({ description: 'Color token for this event: `info`, `success`, `warning`, `danger`, `violet` or `neutral`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiPropertyOptional({ nullable: true, description: 'Project the event belongs to. `null` clears it.' }) @IsOptional() @IsUUID() project_id?: string | null;
    @ApiPropertyOptional({ description: 'Customer (CRM company) the event is for.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiPropertyOptional({ nullable: true, description: 'CRM lead the event relates to. `null` clears it.' }) @IsOptional() @IsUUID() lead_id?: string | null;
    @ApiPropertyOptional({ nullable: true, description: 'CRM contact the event relates to. `null` clears it.' }) @IsOptional() @IsUUID() contact_id?: string | null;
    @ApiPropertyOptional({ description: 'Whether attendees see the other attendees. Default `true`.' }) @IsOptional() @IsBoolean() guests_can_see_guests?: boolean;
    @ApiPropertyOptional({ type: [EventAttendeeInputDto], description: 'People to invite, up to 200: members by `membership_id`, guests by `email`.' }) @IsOptional() @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => EventAttendeeInputDto) attendees?: EventAttendeeInputDto[];
    @ApiPropertyOptional({ type: [EventReminderInputDto], description: 'Reminders, up to 10. Defaults to the event type\'s reminders, else 10 minutes before.' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => EventReminderInputDto) reminders?: EventReminderInputDto[];
    @ApiPropertyOptional({ type: [String], description: 'Rooms or equipment to book, up to 10. A clash answers `409` `resource_conflict`; resources that need approval start as requested.' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUUID('all', { each: true }) resource_ids?: string[];
}

export class UpdateCalendarEventDto extends PartialType(OmitType(CreateCalendarEventDto, ['for_membership_id'] as const)) { }

/** Edit one occurrence of a series: stored as an exception row (recurring_event_id + original_start_at), the series gets an EXDATE. */
export class UpdateOccurrenceDto extends OmitType(UpdateCalendarEventDto, ['recurrence', 'calendar_id'] as const) {
    @ApiProperty({ example: '2027-01-19T10:00:00+02:00', description: 'Start of the occurrence to change (ISO 8601), as returned by the events list.' }) @IsDateString() occurrence_start: string;
}

export class CancelCalendarEventDto {
    @ApiPropertyOptional({ description: 'Reason included in the cancellation notice.' }) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
    @ApiPropertyOptional({ description: 'Cancel only the occurrence of a series that starts at this time (ISO 8601).' }) @IsOptional() @IsDateString() occurrence_start?: string;
    @ApiPropertyOptional({ description: 'When cancelling a whole event, also remove its copies in connected Google and Microsoft calendars. Default `true`; `false` leaves them there, no longer synced.' })
    @IsOptional() @IsBoolean() remove_from_provider?: boolean;
}

export class RespondCalendarEventDto {
    @ApiProperty({ enum: [CalendarAttendeeResponse.ACCEPTED, CalendarAttendeeResponse.TENTATIVE, CalendarAttendeeResponse.DECLINED], description: 'Your response to the invitation.' })
    @IsIn([CalendarAttendeeResponse.ACCEPTED, CalendarAttendeeResponse.TENTATIVE, CalendarAttendeeResponse.DECLINED])
    response: CalendarAttendeeResponse;
    @ApiPropertyOptional({ description: 'Note for the organizer.' }) @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

const isoRange = {
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset), inclusive.', example: '2027-01-04T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset), exclusive. At most 120 days after `from`.', example: '2027-02-01T00:00:00Z' }),
};
const csvUuids = z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().uuid())).optional();

/** GET /calendar/events — occurrences overlapping [from, to) (series expanded server-side). */
export const CalendarEventQuerySchema = z.object({
    ...isoRange,
    calendar_ids: csvUuids.meta({ description: 'Comma-separated calendar IDs to read. Without it: your subscribed calendars plus events you organize or attend.' }),
    event_type_id: z.string().uuid().optional().meta({ description: 'Only events of this event type.' }),
    project_id: z.string().uuid().optional().meta({ description: 'Only events linked to this project.' }),
    search: z.string().trim().max(200).optional().meta({ description: 'Text to find in the title.' }),
    include_cancelled: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().meta({ description: 'Include cancelled events. Default `false`.' }),
    /** Only events I organize or attend. */
    mine: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().meta({ description: 'Only events you organize or attend. Default `false`.' }),
});
export type CalendarEventQuery = z.infer<typeof CalendarEventQuerySchema>;

/** Zod twins for MCP tools. */
export const CreateCalendarEventSchema = z.object({
    calendar_id: z.string().uuid().optional(),
    for_membership_id: z.string().uuid().optional().describe("Create on this member's personal calendar (needs a WRITE share on it or calendar.events.manage)"),
    event_type_id: z.string().uuid().optional(),
    title: z.string().max(300).optional(),
    description: z.string().max(20000).optional(),
    starts_at: z.string().datetime({ offset: true }),
    ends_at: z.string().datetime({ offset: true }),
    all_day: z.boolean().optional(),
    timezone: z.string().max(64).optional(),
    visibility: z.nativeEnum(CalendarEventVisibility).optional(),
    location: z.string().max(500).optional(),
    meeting_url: z.string().url().optional(),
    conferencing: z.enum(['GOOGLE_MEET', 'MICROSOFT_TEAMS']).nullable().optional().describe('Create a Google Meet / Teams link through my connected calendar'),
    project_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    lead_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional(),
    recurrence: z.object({ freq: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']), interval: z.number().int().min(1).max(99).optional(), count: z.number().int().min(1).max(730).nullable().optional(), until: z.string().nullable().optional(), byday: z.array(z.number().int().min(0).max(6)).optional() }).nullable().optional(),
    attendees: z.array(z.object({ membership_id: z.string().uuid().optional(), email: z.string().email().optional(), name: z.string().max(120).optional() })).max(200).optional(),
    reminders: z.array(z.object({ minutes_before: z.number().int().min(0).max(40320) })).max(10).optional(),
    resource_ids: z.array(z.string().uuid()).max(10).optional(),
});

export const UpdateOccurrenceSchema = CreateCalendarEventSchema.omit({ recurrence: true, calendar_id: true, for_membership_id: true }).partial().extend({
    id: z.string().uuid(),
    occurrence_start: z.string().datetime({ offset: true }),
});
