import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { TicketPriority, TicketRelationType, TicketSource, TicketStatusCategory, TicketType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export const TicketQuerySchema = BaseListQuerySchema.extend({
    status_id: z.string().uuid().optional().describe('Only tickets in this status (ID of a ticket status).'),
    status_category: csv(z.nativeEnum(TicketStatusCategory)).meta({ description: 'Only tickets whose status is in one of these categories. Comma-separated.', example: 'NEW,OPEN' }),
    /** `open` = every non-resolved category. */
    state: z.enum(['open', 'closed', 'all']).optional().describe('`open`: statuses in the `NEW`, `OPEN`, `PENDING_CUSTOMER` or `ON_HOLD` category. `closed`: `RESOLVED` or `CLOSED`. `all` or omitted: no filter.'),
    priority: csv(z.nativeEnum(TicketPriority)).meta({ description: 'Only tickets with one of these priorities. Comma-separated.', example: 'HIGH,URGENT' }),
    type: z.nativeEnum(TicketType).optional().describe('Only tickets of this type.'),
    source: z.nativeEnum(TicketSource).optional().describe('Only tickets created through this source.'),
    /** membership id, `me` or `unassigned`. */
    assignee: z.string().optional().meta({ description: '`me` for tickets assigned to you, `unassigned` for tickets without an assignee, or a membership ID.', example: 'me' }),
    inbox_id: z.string().uuid().optional().describe('Only tickets in this support inbox.'),
    team_id: z.string().uuid().optional().describe('Only tickets assigned to this team.'),
    category_id: z.string().uuid().optional().describe('Only tickets in this ticket category.'),
    company_id: z.string().uuid().optional().describe('Only tickets of this customer (CRM company ID).'),
    /** Tickets raised by this CRM contact (requester). */
    requester_contact_id: z.string().uuid().optional().describe('Only tickets raised by this CRM contact.'),
    project_id: z.string().uuid().optional().describe('Only tickets linked to this project.'),
    incident_id: z.string().uuid().optional().describe('Only tickets grouped under this incident.'),
    sla: z.enum(['breached', 'at_risk', 'ok']).optional().describe('`breached`: at least one SLA target was missed. `at_risk`: a target is close to its due time but none is breached yet. `ok`: neither at risk nor breached.'),
    archived: boolish.describe('`true` returns only archived tickets; omitted or `false` returns only active tickets.'),
});
export type TicketQuery = z.infer<typeof TicketQuerySchema>;

export class CreateTicketDto {
    @ApiProperty({ example: 'Checkout page returns 500', description: 'Short summary of the request. Up to 300 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    subject: string;

    @ApiProperty({ required: false, description: 'Full description of the request, in Markdown.' })
    @IsOptional()
    @IsString()
    @MaxLength(50000)
    description?: string;

    @ApiProperty({ required: false, enum: TicketType, description: 'Kind of request. Default: `QUESTION`.' })
    @IsOptional()
    @IsEnum(TicketType)
    type?: TicketType;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'Priority, which selects the SLA targets. Default: the category default priority, then the conversation priority, then `NORMAL`.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ required: false, enum: TicketSource, description: 'Where the ticket came from. Default: `CONVERSATION` when `conversation_id` is set, `API` for API keys, `AI_AGENT` for AI agents, `MANUAL` otherwise.' })
    @IsOptional()
    @IsEnum(TicketSource)
    source?: TicketSource;

    @ApiProperty({ required: false, description: 'Initial ticket status (ID). Default: the default status of the organization.' })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ required: false, description: 'Ticket category (ID). Its defaults fill in priority, inbox, team and SLA policy when they are not sent.' })
    @IsOptional()
    @IsUUID()
    category_id?: string;

    @ApiProperty({ required: false, description: 'Support inbox (ID). Default: the category default inbox, the conversation inbox, then the default inbox from the support settings.' })
    @IsOptional()
    @IsUUID()
    inbox_id?: string;

    @ApiProperty({ required: false, description: 'Team that handles the ticket (ID). Default: the category, conversation or inbox team.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Member to assign the ticket to (membership ID). Default: the inbox default assignee. Assigning someone other than yourself needs `support.tickets.assign`.' })
    @IsOptional()
    @IsUUID()
    assignee_membership_id?: string;

    @ApiProperty({ required: false, description: 'Branch the ticket belongs to (ID). Default: the inbox branch.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'CRM contact who raised the request (ID). Fills in the customer, requester email and name when they are not sent.' })
    @IsOptional()
    @IsUUID()
    requester_contact_id?: string;

    @ApiProperty({ required: false, description: 'Customer (CRM company ID).' })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: 'Email address of the requester; stored in lowercase.', example: 'ana@example.com' })
    @IsOptional()
    @IsEmail()
    requester_email?: string;

    @ApiProperty({ required: false, description: 'Display name of the requester.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    requester_name?: string;

    @ApiProperty({ required: false, description: 'Project the ticket is about (ID). Must belong to the ticket customer. Default: the project of the inbox, when the inbox serves one project.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Create the ticket from this support conversation (ID). It becomes the primary thread, and requester, customer, channel, priority, inbox and team default to the conversation values.' })
    @IsOptional()
    @IsUUID()
    conversation_id?: string;

    @ApiProperty({ required: false, description: 'SLA policy to apply (ID). Default: resolved from the category, inbox, matching policy conditions and the default policy.' })
    @IsOptional()
    @IsUUID()
    sla_policy_id?: string;

    @ApiProperty({ required: false, description: 'Internal due date (ISO 8601), separate from the SLA due dates.', example: '2027-01-15T17:00:00Z' })
    @IsOptional()
    @IsDateString()
    due_at?: string;

    @ApiProperty({ required: false, description: 'Whether the requester can see the ticket in the customer portal. Default: `true`.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;
}

export class UpdateTicketDto extends PartialType(OmitType(CreateTicketDto, ['conversation_id', 'status_id', 'source', 'assignee_membership_id', 'company_id', 'project_id'] as const)) {
    @ApiProperty({ required: false, nullable: true, description: 'Customer (CRM company ID); `null` clears it. A project of another customer is cleared at the same time.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    company_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project (ID); must belong to the ticket customer. On a ticket without a customer, the project customer is set. `null` clears it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Resolution note explaining how the ticket was solved; `null` clears it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(10000)
    resolution?: string | null;
}

export class ChangeTicketStatusDto {
    @ApiProperty({ description: 'Status to move the ticket to (ID of an active ticket status).' })
    @IsUUID()
    status_id: string;

    @ApiProperty({ required: false, description: 'Why the status changed; stored in the status history.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    reason?: string;

    @ApiProperty({ required: false, description: 'Resolution note, stored when moving to a `RESOLVED` status.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    resolution?: string;
}

export class AssignTicketDto {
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

export class EscalateTicketDto {
    @ApiProperty({ required: false, description: 'Member to escalate to (membership ID of an active member). The ticket is reassigned to them.' })
    @IsOptional()
    @IsUUID()
    to_membership_id?: string;

    @ApiProperty({ required: false, description: 'Reason for the escalation, added to the thread as an internal note.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    note?: string;
}

export class MergeTicketDto {
    @ApiProperty({ description: 'Ticket to merge into (ID). It keeps its own data and receives the conversations and followers of the merged ticket.' })
    @IsUUID()
    into_ticket_id: string;
}

export class TicketRelationDto {
    @ApiProperty({ description: 'The other ticket of the relation (ID).' })
    @IsUUID()
    target_ticket_id: string;

    @ApiProperty({ enum: TicketRelationType, description: 'Kind of relation, read from this ticket to the target: `RELATED`, `DUPLICATE_OF`, `BLOCKS` or `SAME_INCIDENT`.' })
    @IsEnum(TicketRelationType)
    type: TicketRelationType;
}

export class FollowerDto {
    @ApiProperty({ required: false, description: 'Member to add as follower (membership ID). Default: you.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;
}

export class LinkConversationDto {
    @ApiProperty({ description: 'Support conversation to link (ID).' })
    @IsUUID()
    conversation_id: string;
}

export class TicketReplyDto {
    @ApiProperty({ enum: ['AGENT', 'INTERNAL_NOTE'], description: '`AGENT` sends a public reply to the requester; `INTERNAL_NOTE` adds a private note for your team.' })
    @IsIn(['AGENT', 'INTERNAL_NOTE'])
    kind: 'AGENT' | 'INTERNAL_NOTE';

    @ApiProperty({ description: 'Message text.' })
    @IsString()
    @MinLength(1)
    @MaxLength(50000)
    body: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of members to mention and notify.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentions?: string[];

    @ApiProperty({ required: false, description: 'Canned response the reply was based on (ID), used for usage statistics.' })
    @IsOptional()
    @IsUUID()
    canned_response_id?: string;

    @ApiProperty({ required: false, description: 'Also move the ticket to this status after posting (ID). Needs `support.tickets.update`.' })
    @IsOptional()
    @IsUUID()
    then_status_id?: string;
}

export class ConvertToTaskDto {
    @ApiProperty({ required: false, description: 'Task title. Default: the ticket subject.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    title?: string;

    @ApiProperty({ required: false, description: 'Task description. Default: the ticket description followed by a reference to the ticket.' })
    @IsOptional()
    @IsString()
    @MaxLength(50000)
    description?: string;

    @ApiProperty({ required: false, description: 'Project of the task (ID). Default: the ticket project, then the category default project.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Team of the task (ID); its task key numbers the task. Default: the ticket team.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Member to assign the task to (membership ID).' })
    @IsOptional()
    @IsUUID()
    assignee_membership_id?: string;

    @ApiProperty({ required: false, description: 'Make the task visible in the customer portal. Default: `false`.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;
}

export class LinkTaskDto {
    @ApiProperty({ description: 'Task to link (ID).' })
    @IsUUID()
    task_id: string;
}

// --- Zod twins for MCP -------------------------------------------------------------------------

export const CreateTicketSchema = z.object({
    subject: z.string().min(1).max(300),
    description: z.string().max(50000).optional(),
    type: z.nativeEnum(TicketType).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    category_id: z.string().uuid().optional(),
    inbox_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    assignee_membership_id: z.string().uuid().optional(),
    requester_contact_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    requester_email: z.string().email().optional(),
    requester_name: z.string().max(200).optional(),
    project_id: z.string().uuid().optional(),
    conversation_id: z.string().uuid().optional(),
});

export const UpdateTicketSchema = z.object({
    id: z.string().uuid(),
    subject: z.string().min(1).max(300).optional(),
    description: z.string().max(50000).optional(),
    type: z.nativeEnum(TicketType).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    category_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    company_id: z.string().uuid().nullable().optional(),
    project_id: z.string().uuid().nullable().optional(),
});

/** MCP: same rules as POST /support/tickets/:id/relations. */
export const TicketRelationSchema = z.object({
    id: z.string().uuid(),
    target_ticket_id: z.string().uuid().describe('The other ticket of the relation'),
    type: z.nativeEnum(TicketRelationType).describe('Read from this ticket to the target: RELATED, DUPLICATE_OF, BLOCKS or SAME_INCIDENT'),
});
