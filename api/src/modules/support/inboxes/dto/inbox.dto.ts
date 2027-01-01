import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { SupportAgentAvailability, SupportChannelType, SupportRoutingStrategy } from 'generated/prisma';
import { z } from 'zod';

export class CreateInboxDto {
    @ApiProperty({ example: 'Web support', description: 'Inbox name. The slug is generated from it.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the inbox is for.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, example: 'info', description: 'Color token used to tag the inbox, such as `info`, `success`, `warning` or `neutral`.' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Team that works this inbox (ID). New tickets without a team take it, and members of the team see its conversations and tickets.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Branch the inbox belongs to (ID). New tickets take it, and members scoped to the branch see its work.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    branch_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Member who gets new tickets of this inbox when no assignee is given (membership ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_assignee_membership_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'SLA policy for tickets of this inbox when neither the request nor the category sets one (ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_sla_policy_id?: string | null;

    @ApiProperty({ required: false, enum: SupportRoutingStrategy, description: 'How new work in the inbox is assigned: `MANUAL`, `ROUND_ROBIN`, `LOAD_BALANCED` or `SKILL_BASED`. Automation rules can override it.' })
    @IsOptional()
    @IsEnum(SupportRoutingStrategy)
    routing_strategy?: SupportRoutingStrategy;

    @ApiProperty({ required: false, nullable: true, description: 'Added below every email reply sent from this inbox. Plain text or HTML (links, images, inline styles). Empty = use the organization default signature.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(20000)
    signature?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Automatic reply of this inbox; `null` for none. Sent once when a customer opens a conversation here (email, chat widget, portal, form, API), delivered like an agent reply: by email on email conversations, in the chat or portal otherwise. It does not count as a first response. Not sent when the channel AI agent answers on its own (`AUTO_REPLY`), nor for logged calls.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(4000)
    auto_reply_body?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project (and its client) this inbox serves, e.g. the support bubble inside that client\'s app. Agents and the AI assistant see it on every conversation; tickets default to it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;
}

export class UpdateInboxDto extends PartialType(CreateInboxDto) { }

@ApiSchema({ name: 'SupportCreateChannelDto' })
export class CreateChannelDto {
    @ApiProperty({ description: 'Inbox the channel delivers to (ID).' })
    @IsUUID()
    inbox_id: string;

    @ApiProperty({ enum: SupportChannelType, description: 'Kind of channel. Cannot be changed after creation.' })
    @IsEnum(SupportChannelType)
    type: SupportChannelType;

    @ApiProperty({ example: 'Support email', description: 'Channel name shown to agents.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'Email channels (required): the support address customers write to; stored in lowercase and unique across connected channels.', example: 'support@example.com' })
    @IsOptional()
    @IsEmail()
    email_address?: string;

    @ApiProperty({ required: false, type: [String], description: 'Widget and live chat channels: sites allowed to embed the widget, as `https://host` origins (`http` only for localhost).', example: ['https://app.example.com'] })
    @IsOptional()
    @IsArray()
    @Matches(/^(https:\/\/[^\s/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/, { each: true, message: 'Each origin must look like https://example.com (http is only accepted for localhost)' })
    allowed_origins?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'Form channels (required): the Docs form whose responses open conversations (ID). Needs `docs.forms.read`.' })
    @IsOptional()
    @IsUUID()
    form_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Phone channels: the support number customers call, shown when logging a call.', example: '+1 555 010 2000' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    @Matches(/^\+?[0-9 ()./-]{3,40}$/, { message: 'Enter a phone number like +1 555 010 2000' })
    phone_number?: string | null;

    @ApiProperty({ required: false, description: 'Free-form widget settings such as colors, welcome text and form fields. The `ai`, `office_hours`, `page_rules` and `work_detection` keys are ignored here and kept; set them with their dedicated endpoints.' })
    @IsOptional()
    @IsObject()
    config?: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'Whether the channel accepts new messages. Default: `true`.' })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;

    @ApiProperty({ required: false, description: 'Whether resolved conversations on this channel request a CSAT rating (when CSAT is enabled in the support settings). Default: `true`.' })
    @IsOptional()
    @IsBoolean()
    csat_enabled?: boolean;
}

@ApiSchema({ name: 'SupportUpdateChannelDto' })
export class UpdateChannelDto extends PartialType(CreateChannelDto) { }

export class UpdateAgentProfileDto {
    @ApiProperty({ required: false, enum: SupportAgentAvailability, description: 'Presence used by routing: `ONLINE`, `AWAY` or `OFFLINE`.' })
    @IsOptional()
    @IsEnum(SupportAgentAvailability)
    availability?: SupportAgentAvailability;

    @ApiProperty({ required: false, nullable: true, description: 'Maximum open conversations routing may give this agent (1 to 500); `null` for no limit.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(500)
    max_open_conversations?: number | null;

    @ApiProperty({ required: false, type: [String], description: 'Skills used by skill-based routing. Replaces the list.', example: ['billing', 'api'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    skills?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Languages the agent answers in. Replaces the list.', example: ['en', 'el'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    languages?: string[];
}

// --- Zod twins for MCP (same fields and rules as the REST bodies) ----------------------------------

const inboxFields = {
    name: z.string().min(1).max(120).describe('Inbox name; the slug is generated from it'),
    description: z.string().max(1000).optional(),
    color: z.string().max(30).optional().describe('Color token: info, success, warning, neutral…'),
    team_id: z.string().uuid().nullable().optional().describe('Team that works this inbox'),
    branch_id: z.string().uuid().nullable().optional(),
    default_assignee_membership_id: z.string().uuid().nullable().optional().describe('Member who gets new tickets when no assignee is given'),
    default_sla_policy_id: z.string().uuid().nullable().optional(),
    routing_strategy: z.nativeEnum(SupportRoutingStrategy).optional().describe('MANUAL, ROUND_ROBIN, LOAD_BALANCED or SKILL_BASED'),
    signature: z.string().max(20000).nullable().optional().describe('Added below every email reply from this inbox; empty = organization default'),
    auto_reply_body: z.string().max(4000).nullable().optional().describe('Automatic reply sent once when a customer opens a conversation here; null for none'),
    project_id: z.string().uuid().nullable().optional().describe('Project (and its client) this inbox serves'),
};
export const CreateInboxSchema = z.object(inboxFields);
export const UpdateInboxSchema = z.object(inboxFields).partial().extend({ id: z.string().uuid() });

const channelFields = {
    inbox_id: z.string().uuid().describe('Inbox the channel delivers to'),
    type: z.nativeEnum(SupportChannelType).describe('Kind of channel; cannot be changed after creation'),
    name: z.string().min(1).max(120),
    email_address: z.string().email().optional().describe('EMAIL (required): the support address customers write to'),
    allowed_origins: z.array(z.string().regex(/^(https:\/\/[^\s/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/, 'Each origin must look like https://example.com (http is only accepted for localhost)')).optional().describe('WIDGET / LIVE_CHAT: sites allowed to embed the widget'),
    form_id: z.string().uuid().nullable().optional().describe('FORM (required): the Docs form whose responses open conversations'),
    phone_number: z.string().max(40).regex(/^\+?[0-9 ()./-]{3,40}$/, 'Enter a phone number like +1 555 010 2000').nullable().optional().describe('PHONE: the support number customers call'),
    config: z.record(z.string(), z.unknown()).optional().describe('Free-form widget settings (colors, welcome text, form fields); ai, office_hours, page_rules and work_detection are set with their own tools'),
    is_active: z.boolean().optional(),
    csat_enabled: z.boolean().optional().describe('Request a CSAT rating when conversations on this channel are resolved'),
};
export const CreateChannelSchema = z.object(channelFields);
export const UpdateChannelSchema = z.object(channelFields).partial().extend({ id: z.string().uuid() });

export const UpdateAgentProfileSchema = z.object({
    membership_id: z.string().uuid().describe('Agent to update; another agent than yourself needs support.inboxes.manage'),
    availability: z.nativeEnum(SupportAgentAvailability).optional().describe('ONLINE, AWAY or OFFLINE'),
    max_open_conversations: z.number().int().min(1).max(500).nullable().optional().describe('null for no limit'),
    skills: z.array(z.string()).optional().describe('Skills for skill-based routing; replaces the list'),
    languages: z.array(z.string()).optional().describe('Languages the agent answers in; replaces the list'),
});
