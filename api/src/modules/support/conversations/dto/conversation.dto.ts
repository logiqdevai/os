import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { SupportCallDirection, SupportChannelType, SupportConversationStatus, SupportParticipantRole, TicketPriority } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

const PHONE_PATTERN = /^\+?[0-9 ()./-]{3,40}$/;
const PHONE_MESSAGE = 'Enter a phone number like +1 555 010 2000';

export const CONVERSATION_VIEWS = ['all', 'mine', 'unassigned', 'mentions', 'participating'] as const;

export const ConversationQuerySchema = BaseListQuerySchema.extend({
    view: z.enum(CONVERSATION_VIEWS).optional().default('all'),
    status: csv(z.nativeEnum(SupportConversationStatus)),
    inbox_id: z.string().uuid().optional(),
    channel_type: z.nativeEnum(SupportChannelType).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    assignee_membership_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
});
export type ConversationQuery = z.infer<typeof ConversationQuerySchema>;

export class CreateConversationDto {
    @ApiProperty({ required: false, description: 'The connected channel the conversation came through (e.g. your API channel). Sets channel_type and the inbox from the channel.' })
    @IsOptional()
    @IsUUID()
    channel_id?: string;

    @ApiProperty({ enum: SupportChannelType, example: 'EMAIL', required: false, description: 'Required without channel_id' })
    @ValidateIf((o: CreateConversationDto) => !o.channel_id)
    @IsEnum(SupportChannelType)
    channel_type?: SupportChannelType;

    @ApiProperty({ required: false, description: 'Defaults to the channel inbox, then to the default inbox' })
    @IsOptional()
    @IsUUID()
    inbox_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    customer_name?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsEmail()
    customer_email?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
    customer_phone?: string;

    @ApiProperty({ required: false, enum: TicketPriority })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ description: 'First message (markdown)' })
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body: string;

    @ApiProperty({ required: false, enum: ['AGENT', 'CUSTOMER'], description: 'AGENT = outbound message to the customer; CUSTOMER = log an inbound message (phone, walk-in)' })
    @IsOptional()
    @IsIn(['AGENT', 'CUSTOMER'])
    first_message_kind?: 'AGENT' | 'CUSTOMER';
}

/** A phone call logged on an existing conversation (13 §1). */
export class LogCallDto {
    @ApiProperty({ enum: SupportCallDirection, description: 'INBOUND = the customer called; OUTBOUND = you called the customer' })
    @IsEnum(SupportCallDirection)
    direction: SupportCallDirection;

    @ApiProperty({ required: false, description: 'Call length in seconds' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(86_400)
    duration_seconds?: number;

    @ApiProperty({ description: 'What was discussed (markdown). Kept in the conversation; never sent to the customer.' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    notes: string;
}

/** A phone call that starts a new conversation on a PHONE channel (13 §1). */
export class LogCallConversationDto extends LogCallDto {
    @ApiProperty({ description: 'The PHONE channel the call came in on' })
    @IsUUID()
    channel_id: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'CRM contact who called; fills name, email and phone' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    customer_name?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsEmail()
    customer_email?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
    customer_phone?: string;

    @ApiProperty({ required: false, enum: TicketPriority })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;
}

@ApiSchema({ name: 'SupportPostMessageDto' })
export class PostMessageDto {
    @ApiProperty({ enum: ['AGENT', 'INTERNAL_NOTE'], description: 'AGENT = public reply to the customer; INTERNAL_NOTE = private note (never shown to customers)' })
    @IsIn(['AGENT', 'INTERNAL_NOTE'])
    kind: 'AGENT' | 'INTERNAL_NOTE';

    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership ids @mentioned (internal notes)' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @IsUUID('all', { each: true })
    mentions?: string[];

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    canned_response_id?: string;

    @ApiProperty({ required: false, enum: ['OPEN', 'PENDING', 'RESOLVED'], description: 'Send and set the conversation status' })
    @IsOptional()
    @IsIn(['OPEN', 'PENDING', 'RESOLVED'])
    then_status?: 'OPEN' | 'PENDING' | 'RESOLVED';
}

export class AssignConversationDto {
    @ApiProperty({ nullable: true, description: 'null = unassign' })
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    assignee_membership_id: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;
}

export class SnoozeConversationDto {
    @ApiProperty({ example: '2026-11-12T09:00:00Z' })
    @IsDateString()
    until: string;
}

export class UpdateConversationDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, enum: TicketPriority })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ required: false, description: 'Transfer to another inbox' })
    @IsOptional()
    @IsUUID()
    inbox_id?: string;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    company_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    contact_id?: string | null;

    @ApiProperty({ required: false, type: [String], description: 'EMAIL: people copied (Cc) on agent replies. Replaces the list; [] removes everyone.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(20)
    @IsEmail({}, { each: true })
    cc_emails?: string[];
}

/** MCP: same fields and rules as PATCH /support/conversations/:id. */
export const UpdateConversationSchema = z.object({
    id: z.string().uuid(),
    subject: z.string().max(300).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    inbox_id: z.string().uuid().optional().describe('Transfer to another inbox'),
    team_id: z.string().uuid().nullable().optional(),
    company_id: z.string().uuid().nullable().optional(),
    contact_id: z.string().uuid().nullable().optional(),
    cc_emails: z.array(z.string().email()).max(20).optional().describe('EMAIL: people copied (Cc) on agent replies; replaces the list'),
});

export class AddParticipantDto {
    @ApiProperty()
    @IsUUID()
    membership_id: string;

    @ApiProperty({ required: false, enum: SupportParticipantRole })
    @IsOptional()
    @IsEnum(SupportParticipantRole)
    role?: SupportParticipantRole;
}

export class MergeConversationDto {
    @ApiProperty()
    @IsUUID()
    into_conversation_id: string;
}

export const PostMessageSchema = z.object({
    id: z.string().uuid(),
    kind: z.enum(['AGENT', 'INTERNAL_NOTE']),
    body: z.string().min(1).max(50000),
    mentions: z.array(z.string().uuid()).max(50).optional(),
    then_status: z.enum(['OPEN', 'PENDING', 'RESOLVED']).optional(),
});

/** MCP: start a conversation (e.g. from your own system through an API channel). Same rules as POST /support/conversations. */
export const CreateConversationSchema = z.object({
    channel_id: z.string().uuid().optional().describe('Connected channel (e.g. an API channel); sets channel_type and inbox'),
    channel_type: z.nativeEnum(SupportChannelType).optional().describe('Required without channel_id'),
    inbox_id: z.string().uuid().optional(),
    subject: z.string().max(300).optional(),
    contact_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    customer_name: z.string().max(200).optional(),
    customer_email: z.string().email().optional(),
    customer_phone: z.string().regex(PHONE_PATTERN).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    body: z.string().min(1).max(50000).describe('First message (markdown)'),
    first_message_kind: z.enum(['AGENT', 'CUSTOMER']).optional().describe('AGENT = outbound message to the customer; CUSTOMER = an inbound request'),
}).refine((v) => !!v.channel_id || !!v.channel_type, { message: 'Give channel_id or channel_type', path: ['channel_type'] });

const CallFields = {
    direction: z.nativeEnum(SupportCallDirection).describe('INBOUND = the customer called; OUTBOUND = you called them'),
    duration_seconds: z.number().int().min(0).max(86_400).optional(),
    notes: z.string().min(1).max(20000).describe('What was discussed; never sent to the customer'),
};

/** MCP: log another phone call on an existing conversation. */
export const LogCallSchema = z.object({ id: z.string().uuid().describe('Conversation id'), ...CallFields });

/** MCP: log a phone call that starts a new conversation on a PHONE channel. */
export const LogCallConversationSchema = z.object({
    ...CallFields,
    channel_id: z.string().uuid().describe('The PHONE channel the call came in on'),
    subject: z.string().max(300).optional(),
    contact_id: z.string().uuid().optional().describe('CRM contact who called; fills name, email and phone'),
    customer_name: z.string().max(200).optional(),
    customer_email: z.string().email().optional(),
    customer_phone: z.string().regex(PHONE_PATTERN).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
});
