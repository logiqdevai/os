import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CrmActivityDirection, CrmActivityStatus, CrmActivityType, CrmPriority } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

export class CreateActivityDto {
    @ApiProperty({ enum: CrmActivityType, description: 'Kind of activity. `MEETING` is a scheduled meeting; `FOLLOW_UP` and `REMINDER` are to-dos with a due time in `starts_at`.' }) @IsEnum(CrmActivityType) type: CrmActivityType;
    @ApiProperty({ example: 'Discovery call', description: 'Short title shown in lists and timelines.' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ enum: CrmActivityStatus, required: false, description: '`PLANNED` (default) schedules the activity; `COMPLETED` logs one that already happened. `CANCELLED` and `NO_SHOW` record that it did not take place.' }) @IsOptional() @IsEnum(CrmActivityStatus) status?: CrmActivityStatus;
    @ApiProperty({ enum: CrmPriority, required: false, description: 'Priority of the activity.' }) @IsOptional() @IsEnum(CrmPriority) priority?: CrmPriority;
    @ApiProperty({ enum: CrmActivityDirection, required: false, description: 'For calls and emails: whether it was `INBOUND` (from the customer) or `OUTBOUND`.' }) @IsOptional() @IsEnum(CrmActivityDirection) direction?: CrmActivityDirection;
    @ApiProperty({ required: false, description: 'Notes or agenda, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiProperty({ required: false, description: 'Company the activity belongs to. When omitted, it is taken from the linked deal or contact.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiProperty({ required: false, description: 'Main contact the activity is with.' }) @IsOptional() @IsUUID() contact_id?: string;
    @ApiProperty({ required: false, description: 'Lead the activity belongs to.' }) @IsOptional() @IsUUID() lead_id?: string;
    @ApiProperty({ required: false, description: 'Deal the activity belongs to.' }) @IsOptional() @IsUUID() deal_id?: string;
    @ApiProperty({ required: false, description: 'Membership ID of the owner. Defaults to you.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Start time of a call or meeting, or due time of a follow-up or reminder (ISO 8601). Drives overdue and due-today filters.', example: '2026-03-02T09:30:00Z' }) @IsOptional() @IsDateString() starts_at?: string;
    @ApiProperty({ required: false, description: 'End time (ISO 8601). Must not be before `starts_at`.', example: '2026-03-02T10:00:00Z' }) @IsOptional() @IsDateString() ends_at?: string;
    @ApiProperty({ required: false, description: 'Duration in minutes (0–1440).' }) @IsOptional() @IsInt() @Min(0) @Max(1440) duration_minutes?: number;
    @ApiProperty({ required: false, description: 'Physical location of a meeting.' }) @IsOptional() @IsString() @MaxLength(300) location?: string;
    @ApiProperty({ required: false, description: 'Video call link.' }) @IsOptional() @IsString() @MaxLength(500) meeting_url?: string;
    @ApiProperty({ required: false, description: 'Calendar event of the meeting (for example one created with a Google Meet or Teams link through `POST /calendar/events`). A linked activity is not shown a second time in the calendar.' }) @IsOptional() @IsUUID() calendar_event_id?: string;
    @ApiProperty({ required: false, description: 'What came out of the activity, up to 2,000 characters.' }) @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of teammates taking part. On update, replaces the current internal participants.' }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) participant_membership_ids?: string[];
    @ApiProperty({ required: false, type: [String], description: 'IDs of CRM contacts taking part. On update, replaces the current contact participants.' }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) participant_contact_ids?: string[];
}

export class UpdateActivityDto extends PartialType(CreateActivityDto) { }

export class CompleteActivityDto {
    @ApiProperty({ required: false, description: 'What came out of the activity, up to 2,000 characters.' }) @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
}

export const CreateActivitySchema = z.object({
    type: z.nativeEnum(CrmActivityType),
    title: z.string().min(1).max(200),
    status: z.nativeEnum(CrmActivityStatus).optional(),
    priority: z.nativeEnum(CrmPriority).optional(),
    direction: z.nativeEnum(CrmActivityDirection).optional(),
    description: z.string().max(5000).optional(),
    company_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional(),
    lead_id: z.string().uuid().optional(),
    deal_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    starts_at: z.string().optional().describe('ISO date-time; due date for follow-ups'),
    ends_at: z.string().optional(),
    duration_minutes: z.number().int().min(0).max(1440).optional(),
    location: z.string().max(300).optional(),
    meeting_url: z.string().max(500).optional(),
    calendar_event_id: z.string().uuid().optional().describe('Calendar event of the meeting, e.g. from calendar_events_create with conferencing'),
    outcome: z.string().max(2000).optional(),
    participant_membership_ids: z.array(z.string().uuid()).optional(),
    participant_contact_ids: z.array(z.string().uuid()).optional(),
});
export const UpdateActivitySchema = CreateActivitySchema.partial();

export const ActivityQuerySchema = BaseListQuerySchema.extend({
    type: csv(z.nativeEnum(CrmActivityType)).meta({ description: 'Only these activity types, comma-separated.', example: 'CALL,MEETING' }),
    status: csv(z.nativeEnum(CrmActivityStatus)).meta({ description: 'Only these statuses, comma-separated.', example: 'PLANNED' }),
    owner: z.string().optional().describe('`me` for your own activities, `unassigned` for activities without an owner, or a membership ID.'),
    company_id: z.string().uuid().optional().describe('Only activities linked to this company.'),
    contact_id: z.string().uuid().optional().describe('Only activities linked to this contact or listing it as a participant.'),
    lead_id: z.string().uuid().optional().describe('Only activities linked to this lead.'),
    deal_id: z.string().uuid().optional().describe('Only activities linked to this deal.'),
    /** overdue = planned and due before now · today · upcoming · open = all planned */
    due: z.enum(['overdue', 'today', 'upcoming', 'open']).optional().describe('Planned activities only: `overdue` (due before now), `today` (due today), `upcoming` (due from now on) or `open` (all planned).'),
    from: z.string().optional().meta({ description: 'Earliest `starts_at` (ISO 8601 date or date-time).', example: '2026-03-01' }),
    to: z.string().optional().meta({ description: 'Latest `starts_at` (ISO 8601 date or date-time).', example: '2026-03-31' }),
});
export type ActivityQuery = z.infer<typeof ActivityQuerySchema>;
