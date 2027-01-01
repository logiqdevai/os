import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { SupportCallDirection, SupportChannelType, SupportConversationStatus, SupportParticipantRole, TicketPriority } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

const PHONE_PATTERN = /^\+?[0-9 ()./-]{3,40}$/;
const PHONE_MESSAGE = 'Enter a phone number like +1 555 010 2000';

export const CONVERSATION_VIEWS = ['all', 'mine', 'unassigned', 'mentions', 'participating'] as const;

export const ConversationQuerySchema = BaseListQuerySchema.extend({
    view: z.enum(CONVERSATION_VIEWS).optional().default('all').describe('Inbox view. `all`: every conversation you can see. `mine`: assigned to you. `unassigned`: no assignee. `mentions`: an internal note mentions you. `participating`: you are a participant. Default: `all`.'),
    status: csv(z.nativeEnum(SupportConversationStatus)).meta({ description: 'Only conversations in one of these statuses. Comma-separated.', example: 'OPEN,PENDING' }),
    inbox_id: z.string().uuid().optional().describe('Only conversations in this support inbox.'),
    channel_type: z.nativeEnum(SupportChannelType).optional().describe('Only conversations on this kind of channel.'),
    priority: z.nativeEnum(TicketPriority).optional().describe('Only conversations with this priority.'),
    assignee_membership_id: z.string().uuid().optional().describe('Only conversations assigned to this member (membership ID).'),
    company_id: z.string().uuid().optional().describe('Only conversations of this customer (CRM company ID).'),
    contact_id: z.string().uuid().optional().describe('Only conversations with this CRM contact.'),
    team_id: z.string().uuid().optional().describe('Only conversations assigned to this team.'),
});
export type ConversationQuery = z.infer<typeof ConversationQuerySchema>;

export class CreateConversationDto {
    @ApiProperty({ required: false, description: 'Connected support channel the conversation belongs to (ID), for example your API channel. Sets `channel_type` and the default inbox from the channel. The channel must be active.' })
    @IsOptional()
    @IsUUID()
    channel_id?: string;

    @ApiProperty({ enum: SupportChannelType, example: 'EMAIL', required: false, description: 'Kind of channel. Required when `channel_id` is not sent; must match the channel type when it is.' })
    @ValidateIf((o: CreateConversationDto) => !o.channel_id)
    @IsEnum(SupportChannelType)
    channel_type?: SupportChannelType;

    @ApiProperty({ required: false, description: 'Support inbox (ID). Default: the channel inbox, then the default inbox from the support settings.' })
    @IsOptional()
    @IsUUID()
    inbox_id?: string;

    @ApiProperty({ required: false, description: 'Conversation subject.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'CRM contact the conversation is with (ID). Fills in the company, customer name, email and phone when they are not sent.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false, description: 'Customer (CRM company ID).' })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: 'Display name of the customer.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    customer_name?: string;

    @ApiProperty({ required: false, description: 'Email address of the customer; stored in lowercase. Needed for email replies.', example: 'ana@example.com' })
    @IsOptional()
    @IsEmail()
    customer_email?: string;

    @ApiProperty({ required: false, description: 'Phone number of the customer.', example: '+1 555 010 2000' })
    @IsOptional()
    @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
    customer_phone?: string;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'Priority. Default: `NORMAL`.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ description: 'Text of the first message, in Markdown.' })
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body: string;

    @ApiProperty({ required: false, enum: ['AGENT', 'CUSTOMER'], description: '`AGENT` (default): an outbound message from you to the customer. `CUSTOMER`: record an inbound message that reached you another way, such as a phone call or a visit.' })
    @IsOptional()
    @IsIn(['AGENT', 'CUSTOMER'])
    first_message_kind?: 'AGENT' | 'CUSTOMER';
}

/** A phone call logged on an existing conversation (13 §1). */
export class LogCallDto {
    @ApiProperty({ enum: SupportCallDirection, description: '`INBOUND`: the customer called you. `OUTBOUND`: you called the customer.' })
    @IsEnum(SupportCallDirection)
    direction: SupportCallDirection;

    @ApiProperty({ required: false, description: 'Call length in seconds, up to 86400.', example: 420 })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(86_400)
    duration_seconds?: number;

    @ApiProperty({ description: 'What was discussed, in Markdown. Kept in the conversation; never sent to the customer.' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    notes: string;
}

/** A phone call that starts a new conversation on a PHONE channel (13 §1). */
export class LogCallConversationDto extends LogCallDto {
    @ApiProperty({ description: 'The active `PHONE` channel the call belongs to (ID).' })
    @IsUUID()
    channel_id: string;

    @ApiProperty({ required: false, description: 'Conversation subject.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'CRM contact on the call (ID). Fills in the company, name, email and phone when they are not sent.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false, description: 'Display name of the caller.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    customer_name?: string;

    @ApiProperty({ required: false, description: 'Email address of the caller; enables email replies on the conversation.', example: 'ana@example.com' })
    @IsOptional()
    @IsEmail()
    customer_email?: string;

    @ApiProperty({ required: false, description: 'Phone number of the caller.', example: '+1 555 010 2000' })
    @IsOptional()
    @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
    customer_phone?: string;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'Priority. Default: `NORMAL`.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;
}

@ApiSchema({ name: 'SupportPostMessageDto' })
export class PostMessageDto {
    @ApiProperty({ enum: ['AGENT', 'INTERNAL_NOTE'], description: '`AGENT`: public reply to the customer. `INTERNAL_NOTE`: private note, never shown to customers.' })
    @IsIn(['AGENT', 'INTERNAL_NOTE'])
    kind: 'AGENT' | 'INTERNAL_NOTE';

    @ApiProperty({ description: 'Message text, in Markdown.' })
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of members to mention (internal notes only, up to 50). Inactive members are ignored.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @IsUUID('all', { each: true })
    mentions?: string[];

    @ApiProperty({ required: false, description: 'Canned response the message was based on (ID). Its usage count goes up.' })
    @IsOptional()
    @IsUUID()
    canned_response_id?: string;

    @ApiProperty({ required: false, enum: ['OPEN', 'PENDING', 'RESOLVED'], description: 'Also set the conversation status after posting. `RESOLVED` needs `support.conversations.close`.' })
    @IsOptional()
    @IsIn(['OPEN', 'PENDING', 'RESOLVED'])
    then_status?: 'OPEN' | 'PENDING' | 'RESOLVED';
}

export class AssignConversationDto {
    @ApiProperty({ nullable: true, description: 'Member to assign (membership ID of an active member), or `null` to unassign.' })
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    assignee_membership_id: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Team to assign (ID), or `null` to clear it. Leave out to keep the current team.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;
}

export class SnoozeConversationDto {
    @ApiProperty({ example: '2026-11-12T09:00:00Z', description: 'When the conversation reopens (ISO 8601). Must be in the future.' })
    @IsDateString()
    until: string;
}

export class UpdateConversationDto {
    @ApiProperty({ required: false, description: 'Conversation subject.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'Priority.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ required: false, description: 'Transfer the conversation to this active inbox (ID).' })
    @IsOptional()
    @IsUUID()
    inbox_id?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Team (ID), or `null` to clear it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Customer (CRM company ID), or `null` to clear it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    company_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'CRM contact (ID), or `null` to clear it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    contact_id?: string | null;

    @ApiProperty({ required: false, type: [String], description: 'Email conversations: addresses copied (Cc) on agent replies, up to 20. Replaces the list; `[]` removes everyone.' })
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
    @ApiProperty({ description: 'Member to add (membership ID of an active member).' })
    @IsUUID()
    membership_id: string;

    @ApiProperty({ required: false, enum: SupportParticipantRole, description: 'Role on the conversation. Default: `COLLABORATOR`.' })
    @IsOptional()
    @IsEnum(SupportParticipantRole)
    role?: SupportParticipantRole;
}

export class MergeConversationDto {
    @ApiProperty({ description: 'Conversation to merge into (ID). It receives all messages of the merged conversation.' })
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

/** MCP: same rules as POST /support/conversations/:id/snooze. */
export const SnoozeConversationSchema = z.object({
    id: z.string().uuid(),
    until: z.string().datetime({ offset: true }).describe('When the conversation reopens (ISO 8601); must be in the future'),
});

/** MCP: same rules as POST /support/conversations/:id/participants. */
export const AddParticipantSchema = z.object({
    id: z.string().uuid(),
    membership_id: z.string().uuid().describe('Member to add (membership ID of an active member)'),
    role: z.nativeEnum(SupportParticipantRole).optional().describe('Role on the conversation. Default COLLABORATOR'),
});
