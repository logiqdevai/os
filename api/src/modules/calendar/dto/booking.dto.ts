import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested,
} from 'class-validator';
import { BookingHostAssignment, BookingLinkAudience, BookingLinkStatus, CalendarBookingStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class BookingHostDto {
    @ApiProperty({ description: 'Active member who hosts bookings from this link.' }) @IsUUID() membership_id: string;
    @ApiPropertyOptional({ description: 'Order of the host, lowest first, from 0 to 100. Single-host links use the first host; round robin prefers lower numbers. Defaults to the position in the list.' }) @IsOptional() @IsInt() @Min(0) @Max(100) priority?: number;
}

export class BookingQuestionDto {
    @ApiProperty({ example: 'company', description: 'Key the answer is stored under: lowercase letters, digits and underscores, starting with a letter.' }) @Matches(/^[a-z][a-z0-9_]{0,39}$/) key: string;
    @ApiProperty({ example: 'Company', description: 'Question shown on the booking page.' }) @IsString() @MaxLength(120) label: string;
    @ApiPropertyOptional({ enum: ['text', 'textarea'], description: 'Input type. Default `text`.' }) @IsOptional() @IsIn(['text', 'textarea']) type?: 'text' | 'textarea';
    @ApiPropertyOptional({ description: 'Whether the invitee must answer.' }) @IsOptional() @IsBoolean() required?: boolean;
}

export class CreateBookingLinkDto {
    @ApiProperty({ example: 'intro-call', description: 'Link slug, unique in your organization: 2 to 60 lowercase letters, digits and dashes. Forms the public path `/book/<organization slug>/<slug>`.' }) @Matches(/^[a-z0-9][a-z0-9-]{1,59}$/, { message: 'Use 2–60 lowercase letters, digits and dashes' }) slug: string;
    @ApiProperty({ example: 'Intro call', description: 'Name shown on the booking page.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ description: 'Text shown on the booking page.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiPropertyOptional({ enum: BookingLinkStatus, description: '`ACTIVE` (default) takes bookings; `DRAFT` and `PAUSED` do not; `ARCHIVED` retires the link.' }) @IsOptional() @IsEnum(BookingLinkStatus) status?: BookingLinkStatus;
    @ApiPropertyOptional({ enum: BookingLinkAudience, description: 'Who the link is for. Default `PUBLIC`; only public links are served by the public booking endpoints.' }) @IsOptional() @IsEnum(BookingLinkAudience) audience?: BookingLinkAudience;
    @ApiPropertyOptional({ description: 'Event type of the events created by bookings. Defaults to the system booking type.' }) @IsOptional() @IsUUID() event_type_id?: string;
    @ApiPropertyOptional({ description: 'Customer (CRM company) that bookings and their events are linked to.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiPropertyOptional({ enum: BookingHostAssignment, description: '`SINGLE` (default): the first host. `ROUND_ROBIN`: any free host, by priority then least recently booked. `COLLECTIVE`: every host must be free and attends.' }) @IsOptional() @IsEnum(BookingHostAssignment) host_assignment?: BookingHostAssignment;
    @ApiProperty({ type: [BookingHostDto], description: 'Hosts, 1 to 20, each listed once.' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => BookingHostDto) hosts: BookingHostDto[];
    @ApiPropertyOptional({ default: 30, description: 'Meeting length in minutes, 5 to 480. Default 30.' }) @IsOptional() @IsInt() @Min(5) @Max(480) duration_minutes?: number;
    @ApiPropertyOptional({ type: [Number], example: [15, 60], description: 'Other meeting lengths the invitee may pick on the booking page, in minutes (5 to 480, up to 10, duplicates and the main duration are dropped). Empty: fixed duration. Default empty.' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsInt({ each: true }) @Min(5, { each: true }) @Max(480, { each: true }) duration_options?: number[];
    @ApiPropertyOptional({ default: 30, description: 'Minutes between offered start times, 5 to 240. Defaults to the duration.' }) @IsOptional() @IsInt() @Min(5) @Max(240) slot_interval_minutes?: number;
    @ApiPropertyOptional({ description: 'Free minutes needed before a booking, 0 to 240. Default 0.' }) @IsOptional() @IsInt() @Min(0) @Max(240) buffer_before_minutes?: number;
    @ApiPropertyOptional({ description: 'Free minutes needed after a booking, 0 to 240. Default 0.' }) @IsOptional() @IsInt() @Min(0) @Max(240) buffer_after_minutes?: number;
    @ApiPropertyOptional({ default: 60, description: 'Minimum minutes between now and a bookable start, up to 43200 (30 days). Default 60.' }) @IsOptional() @IsInt() @Min(0) @Max(43200) min_notice_minutes?: number;
    @ApiPropertyOptional({ default: 60, description: 'How many days ahead invitees can book, 1 to 365. Default 60.' }) @IsOptional() @IsInt() @Min(1) @Max(365) max_days_ahead?: number;
    @ApiPropertyOptional({ nullable: true, description: 'Maximum pending or confirmed bookings per day in the link\'s time zone, 1 to 100. `null`: no limit.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(100) max_bookings_per_day?: number | null;
    @ApiPropertyOptional({ description: 'Bookings start as `PENDING` with a tentative event until a host confirms them. Default `false`.' }) @IsOptional() @IsBoolean() requires_confirmation?: boolean;
    @ApiPropertyOptional({ example: 'Europe/Athens', description: 'IANA time zone shown on the booking page and used for the daily limit. Defaults to yours.' }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
    @ApiPropertyOptional({ description: 'Location of the meeting, copied to the event.' }) @IsOptional() @IsString() @MaxLength(500) location?: string;
    @ApiPropertyOptional({ type: [BookingQuestionDto], description: 'Extra questions on the booking form, up to 10.' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => BookingQuestionDto) questions?: BookingQuestionDto[];
    @ApiPropertyOptional({ description: 'Message shown to the invitee after booking.' }) @IsOptional() @IsString() @MaxLength(2000) confirmation_message?: string;
    @ApiPropertyOptional({ example: 'https://example.com/thanks', description: 'Page the invitee is sent to after booking. An empty string clears it.' }) @IsOptional() @ValidateIf((_, v) => !!v) @IsUrl({ require_protocol: true }) redirect_url?: string;
    @ApiPropertyOptional({ nullable: true, description: 'Minimum notice in minutes for cancelling a booking, 0 to 43200: a host cannot cancel a booking that starts sooner than this (`409` `booking_cancellation_notice`); people with `calendar.bookings.manage` still can. `null`: no limit (default) and clears it.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(43200) cancellation_notice_minutes?: number | null;
}

export class UpdateBookingLinkDto extends PartialType(CreateBookingLinkDto) { }

export class BookingActionDto {
    @ApiPropertyOptional({ description: 'Reason or note. Stored as the cancellation reason when cancelling a booking, or as the decision note on a resource request.' }) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}

export class PublicBookingDto {
    @ApiProperty({ example: '2027-01-12T10:00:00Z', description: 'Start of the chosen slot (ISO 8601), exactly as returned by the slots endpoint.' }) @IsDateString() starts_at: string;
    @ApiPropertyOptional({ description: 'Meeting length in minutes when the link offers several durations. Defaults to the link\'s duration.' }) @IsOptional() @IsInt() @Min(5) @Max(480) duration?: number;
    @ApiProperty({ example: 'Europe/Athens', description: 'Invitee\'s IANA time zone, stored on the booking.' }) @IsString() @MaxLength(64) timezone: string;
    @ApiProperty({ example: 'Maria Papadopoulou', description: 'Invitee\'s name.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiProperty({ example: 'maria@example.com', description: 'Invitee\'s email, added to the event as a guest.' }) @IsEmail() email: string;
    @ApiPropertyOptional({ description: 'Invitee\'s phone number.' }) @IsOptional() @IsString() @MaxLength(40) phone?: string;
    @ApiPropertyOptional({ description: 'Notes from the invitee, added to the event description.' }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
    @ApiPropertyOptional({ type: Object, example: {"company": "Acme Ltd"}, description: 'Answers to the link\'s questions, keyed by question `key`. Required questions must be answered; each answer up to 2000 characters.' }) @IsOptional() @IsObject() answers?: Record<string, string>;
}

export const BookingLinkQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(BookingLinkStatus).optional().meta({ description: 'Only links with this status. Without it, archived links are left out.' }),
    audience: z.nativeEnum(BookingLinkAudience).optional().meta({ description: 'Only links for this audience.' }),
});
export type BookingLinkQuery = z.infer<typeof BookingLinkQuerySchema>;

export const BookingQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(CalendarBookingStatus).optional().meta({ description: 'Only bookings with this status.' }),
    booking_link_id: z.string().uuid().optional().meta({ description: 'Only bookings made through this link.' }),
    upcoming: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional().meta({ description: '`true` keeps bookings that have not started yet, soonest first. Default `false`.' }),
});
export type BookingQuery = z.infer<typeof BookingQuerySchema>;

export const PublicSlotsQuerySchema = z.object({
    from: z.string().datetime({ offset: true }).meta({ description: 'Start of the range (ISO 8601 with offset).', example: '2027-01-11T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).meta({ description: 'End of the range (ISO 8601 with offset). Cut to the booking window and to 62 days.', example: '2027-01-18T00:00:00Z' }),
    duration: z.coerce.number().int().min(5).max(480).optional().meta({ description: 'Meeting length in minutes when the link offers several durations, 5 to 480. Defaults to the link\'s duration.' }),
});
export type PublicSlotsQuery = z.infer<typeof PublicSlotsQuerySchema>;

/** Zod twins of the booking link DTOs for MCP tools (same fields and limits). */
export const CreateBookingLinkSchema = z.object({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, 'Use 2–60 lowercase letters, digits and dashes').describe('Unique in the organization; public path /book/<organization slug>/<slug>.'),
    name: z.string().min(1).max(120),
    description: z.string().max(5000).optional(),
    status: z.nativeEnum(BookingLinkStatus).optional().describe('ACTIVE (default) takes bookings; DRAFT and PAUSED do not; ARCHIVED retires the link.'),
    audience: z.nativeEnum(BookingLinkAudience).optional().describe('Default PUBLIC; only public links are served on the public booking page.'),
    event_type_id: z.string().uuid().optional().describe('Defaults to the system booking type.'),
    company_id: z.string().uuid().optional().describe('CRM company bookings are linked to.'),
    host_assignment: z.nativeEnum(BookingHostAssignment).optional().describe('SINGLE (default, first host), ROUND_ROBIN (any free host) or COLLECTIVE (every host must be free).'),
    hosts: z.array(z.object({
        membership_id: z.string().uuid(),
        priority: z.number().int().min(0).max(100).optional().describe('Lowest first; defaults to the position in the list.'),
    })).min(1).max(20).describe('Hosts, 1 to 20, each listed once.'),
    duration_minutes: z.number().int().min(5).max(480).optional().describe('Default 30.'),
    duration_options: z.array(z.number().int().min(5).max(480)).max(10).optional().describe('Other lengths the invitee may pick, in minutes.'),
    slot_interval_minutes: z.number().int().min(5).max(240).optional().describe('Minutes between offered start times; defaults to the duration.'),
    buffer_before_minutes: z.number().int().min(0).max(240).optional(),
    buffer_after_minutes: z.number().int().min(0).max(240).optional(),
    min_notice_minutes: z.number().int().min(0).max(43200).optional().describe('Default 60.'),
    max_days_ahead: z.number().int().min(1).max(365).optional().describe('Default 60.'),
    max_bookings_per_day: z.number().int().min(1).max(100).nullable().optional().describe('null: no limit.'),
    requires_confirmation: z.boolean().optional().describe('Bookings start PENDING until a host confirms. Default false.'),
    timezone: z.string().max(64).optional().describe('IANA time zone; defaults to yours.'),
    location: z.string().max(500).optional(),
    questions: z.array(z.object({
        key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
        label: z.string().max(120),
        type: z.enum(['text', 'textarea']).optional(),
        required: z.boolean().optional(),
    })).max(10).optional().describe('Extra questions on the booking form, up to 10.'),
    confirmation_message: z.string().max(2000).optional(),
    redirect_url: z.union([z.literal(''), z.string().url()]).optional().describe('Page the invitee is sent to after booking; empty string clears it.'),
    cancellation_notice_minutes: z.number().int().min(0).max(43200).nullable().optional().describe('Hosts cannot cancel bookings starting sooner than this; null: no limit.'),
});
export const UpdateBookingLinkSchema = CreateBookingLinkSchema.partial().extend({ id: z.string().uuid() });
