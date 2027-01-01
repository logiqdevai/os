import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { TicketPriority, TicketStatusCategory } from 'generated/prisma';
import { z } from 'zod';

export class CreateTicketStatusDto {
    @ApiProperty({ example: 'Waiting on vendor', description: 'Status name. The slug is generated from it on create.' })
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;

    @ApiProperty({ enum: TicketStatusCategory, description: 'Behaviour of the status. `NEW`, `OPEN`, `PENDING_CUSTOMER` and `ON_HOLD` count as open; `RESOLVED` and `CLOSED` count as closed and set the resolution timestamps.' })
    @IsEnum(TicketStatusCategory)
    category: TicketStatusCategory;

    @ApiProperty({ required: false, example: 'warning', description: 'Color token, such as `info`, `success`, `warning` or `neutral`.' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, description: 'Make this the status of new tickets. Clears the flag on the previous default.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, description: 'Pause the SLA timers while a ticket is in this status, for example while waiting on the customer.' })
    @IsOptional()
    @IsBoolean()
    pauses_sla?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Slugs of the statuses a ticket in this status may move to by hand. Empty: any status.', example: ['open', 'resolved'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    allowed_transitions?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'Label customers see in the portal instead of the internal name; `null` to use the name.', example: 'Awaiting your reply' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(60)
    customer_label?: string | null;
}

export class UpdateTicketStatusDto extends PartialType(CreateTicketStatusDto) { }

export class ArchiveTicketStatusDto {
    @ApiProperty({ required: false, description: 'Status that tickets currently in this one move to (ID). Required when tickets use the status.' })
    @IsOptional()
    @IsUUID()
    replacement_status_id?: string;
}

export class ReorderDto {
    @ApiProperty({ type: [String], description: 'Every ID in the new display order (up to 200).' })
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    ids: string[];
}

export class CreateTicketCategoryDto {
    @ApiProperty({ example: 'Billing', description: 'Category name, unique in the organization.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;

    @ApiProperty({ required: false, description: 'What the category covers.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, description: 'Color token, such as `info` or `warning`.' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Parent category (ID), or `null` for a top-level category.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    parent_category_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Team for new tickets in this category (ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_team_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Inbox for new tickets in this category (ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_inbox_id?: string | null;

    @ApiProperty({ required: false, nullable: true, enum: TicketPriority, description: 'Priority for new tickets in this category.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsEnum(TicketPriority)
    default_priority?: TicketPriority | null;

    @ApiProperty({ required: false, nullable: true, description: 'SLA policy for new tickets in this category (ID). Takes precedence over the inbox default.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_sla_policy_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project for tasks created when a ticket in this category is converted to a task (ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_project_id?: string | null;

    @ApiProperty({ required: false, type: [String], description: 'Hints that help the AI classify tickets into this category, such as typical phrases.', example: ['invoice', 'refund'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    ai_hints?: string[];
}

export class UpdateTicketCategoryDto extends PartialType(CreateTicketCategoryDto) { }

// --- Zod twins for MCP (same fields and rules as the REST bodies) ----------------------------------

const ticketStatusFields = {
    name: z.string().min(1).max(60),
    category: z.nativeEnum(TicketStatusCategory).describe('NEW, OPEN, PENDING_CUSTOMER, ON_HOLD, RESOLVED or CLOSED'),
    color: z.string().max(30).optional(),
    is_default: z.boolean().optional().describe('Status of new tickets'),
    pauses_sla: z.boolean().optional().describe('SLA timers pause while a ticket is in this status'),
    allowed_transitions: z.array(z.string()).optional().describe('Slugs of the statuses a ticket in this status may move to by hand; empty = any'),
    customer_label: z.string().max(60).nullable().optional().describe('Name customers see in the portal'),
};
export const CreateTicketStatusSchema = z.object(ticketStatusFields);
export const UpdateTicketStatusSchema = z.object(ticketStatusFields).partial().extend({ id: z.string().uuid() });
export const ArchiveTicketStatusSchema = z.object({ id: z.string().uuid(), replacement_status_id: z.string().uuid().optional().describe('Status that tickets in this one move to; required when tickets use the status') });
export const ReorderSchema = z.object({ ids: z.array(z.string().uuid()).max(200).describe('All IDs in the new order') });

const ticketCategoryFields = {
    name: z.string().min(1).max(80),
    description: z.string().max(1000).optional(),
    color: z.string().max(30).optional(),
    parent_category_id: z.string().uuid().nullable().optional(),
    default_team_id: z.string().uuid().nullable().optional(),
    default_inbox_id: z.string().uuid().nullable().optional(),
    default_priority: z.nativeEnum(TicketPriority).nullable().optional(),
    default_sla_policy_id: z.string().uuid().nullable().optional(),
    default_project_id: z.string().uuid().nullable().optional().describe('Project for tasks created when a ticket in this category is converted to a task'),
    ai_hints: z.array(z.string()).optional().describe('Words and phrases that help the AI classify tickets into this category'),
};
export const CreateTicketCategorySchema = z.object(ticketCategoryFields);
export const UpdateTicketCategorySchema = z.object(ticketCategoryFields).partial().extend({ id: z.string().uuid() });
