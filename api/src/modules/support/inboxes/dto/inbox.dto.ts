import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { SupportAgentAvailability, SupportChannelType, SupportRoutingStrategy } from 'generated/prisma';

export class CreateInboxDto {
    @ApiProperty({ example: 'Web support' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, example: 'info' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    branch_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_assignee_membership_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_sla_policy_id?: string | null;

    @ApiProperty({ required: false, enum: SupportRoutingStrategy })
    @IsOptional()
    @IsEnum(SupportRoutingStrategy)
    routing_strategy?: SupportRoutingStrategy;

    @ApiProperty({ required: false, nullable: true, description: 'Added below every email reply sent from this inbox. Plain text or HTML (links, images, inline styles). Empty = use the organization default signature.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(20000)
    signature?: string | null;

    @ApiProperty({ required: false, nullable: true })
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
    @ApiProperty()
    @IsUUID()
    inbox_id: string;

    @ApiProperty({ enum: SupportChannelType })
    @IsEnum(SupportChannelType)
    type: SupportChannelType;

    @ApiProperty({ example: 'Support email' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'EMAIL: inbound address' })
    @IsOptional()
    @IsEmail()
    email_address?: string;

    @ApiProperty({ required: false, type: [String], description: 'WIDGET / LIVE_CHAT: allowed https origins' })
    @IsOptional()
    @IsArray()
    @Matches(/^(https:\/\/[^\s/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/, { each: true, message: 'Each origin must look like https://example.com (http is only accepted for localhost)' })
    allowed_origins?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'FORM (required): the Docs form whose responses open conversations; needs docs.forms.read.' })
    @IsOptional()
    @IsUUID()
    form_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'PHONE: the support number customers call (shown when logging a call)' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    @Matches(/^\+?[0-9 ()./-]{3,40}$/, { message: 'Enter a phone number like +1 555 010 2000' })
    phone_number?: string | null;

    @ApiProperty({ required: false, description: 'Widget colours, welcome text, form fields. The `ai` and `office_hours` keys are kept; change them with PUT /support/channels/:id/ai-agent and /office-hours.' })
    @IsOptional()
    @IsObject()
    config?: Record<string, unknown>;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    csat_enabled?: boolean;
}

@ApiSchema({ name: 'SupportUpdateChannelDto' })
export class UpdateChannelDto extends PartialType(CreateChannelDto) { }

export class UpdateAgentProfileDto {
    @ApiProperty({ required: false, enum: SupportAgentAvailability })
    @IsOptional()
    @IsEnum(SupportAgentAvailability)
    availability?: SupportAgentAvailability;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(500)
    max_open_conversations?: number | null;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    skills?: string[];

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    languages?: string[];
}
