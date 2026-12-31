import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CommChannel, CommMessageKind, CommMessageSource, CommMessageStatus, CommTemplateCategory } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export class SendMessageDto {
    @ApiProperty({ enum: CommChannel, description: 'Channel to send on: `EMAIL` or `SMS`.' })
    @IsEnum(CommChannel)
    channel: CommChannel;

    @ApiProperty({ required: false, example: 'client@example.com', description: 'Recipient email address, or phone number in E.164 format (e.g. `+306912345678`) for SMS. Optional when `contact_id` is given: the contact email, or mobile then phone for SMS, is used.' })
    @IsOptional()
    @IsString()
    @MaxLength(254)
    to_address?: string;

    @ApiProperty({ required: false, description: 'Recipient display name. Defaults to the contact name; without a contact it also fills `{{first_name}}` and `{{full_name}}`.' })
    @IsOptional()
    @IsString()
    @MaxLength(160)
    to_name?: string;

    @ApiProperty({ required: false, description: 'CRM contact the message is for (UUID). Supplies the address, personalization values and the company link, and shows the message in the contact history.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false, description: 'Template to use (UUID). Its published version provides the subject, body, category and default sender; fields you send override it.' })
    @IsOptional()
    @IsUUID()
    template_id?: string;

    @ApiProperty({ required: false, example: 'Your project update, {{first_name}}', description: 'Email subject with optional `{{variables}}`. Required for email (directly or from the template); ignored for SMS.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'HTML body (email only) with optional `{{variables}}`. Variable values are HTML-escaped.' })
    @IsOptional()
    @IsString()
    @MaxLength(500_000)
    body_html?: string;

    @ApiProperty({ required: false, description: 'Plain-text body: the SMS text, or the text version of an email. Generated from `body_html` when omitted.' })
    @IsOptional()
    @IsString()
    @MaxLength(100_000)
    body_text?: string;

    @ApiProperty({ required: false, description: 'Sender identity to send from (UUID), for the same channel. Defaults to the template sender, then the default verified sender of the channel.' })
    @IsOptional()
    @IsUUID()
    sender_identity_id?: string;

    @ApiProperty({ required: false, description: 'Address replies go to, overriding the sender identity reply-to.' })
    @IsOptional()
    @IsString()
    @MaxLength(254)
    reply_to_address?: string;

    @ApiProperty({ required: false, enum: [CommMessageKind.CUSTOMER, CommMessageKind.TRANSACTIONAL], default: 'CUSTOMER', description: '`CUSTOMER` for regular one-off messages, blocked by any suppression; `TRANSACTIONAL` for service messages (invoices, contracts), blocked only by suppressions that block transactional mail.' })
    @IsOptional()
    @IsIn([CommMessageKind.CUSTOMER, CommMessageKind.TRANSACTIONAL])
    kind?: CommMessageKind;

    @ApiProperty({ required: false, enum: CommTemplateCategory, description: 'Category for reporting. Defaults to the template category.' })
    @IsOptional()
    @IsEnum(CommTemplateCategory)
    category?: CommTemplateCategory;

    @ApiProperty({ required: false, description: 'CRM company to link the message to (UUID). Defaults to the company of the contact.' })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: 'Project to link the message to (UUID).' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Branch the message belongs to (UUID). Decides visibility under branch-scoped permissions and prefers that branch default sender.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, example: '2027-01-15T09:00:00Z', description: 'Send later at this time (ISO 8601). Must not be in the past.' })
    @IsOptional()
    @IsDateString()
    scheduled_at?: string;

    @ApiProperty({ required: false, description: 'Message this one follows up on (UUID). The new message joins that message conversation thread.' })
    @IsOptional()
    @IsUUID()
    in_reply_to_message_id?: string;

    @ApiProperty({ required: false, default: true, description: '`false` saves the message as a draft without sending; send it later with the send draft endpoint.' })
    @IsOptional()
    @IsBoolean()
    send?: boolean;
}

export class CancelMessageDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    reason?: string;
}

export const MessageQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only messages of this channel.'),
    kind: csv(z.nativeEnum(CommMessageKind)).meta({ description: 'One or more message kinds, separated by commas. `NOTIFICATION` is only returned to holders of `communications.settings.manage`.', example: 'CUSTOMER,TRANSACTIONAL' }),
    source: z.nativeEnum(CommMessageSource).optional().describe('Only messages created from this source (app, API, campaign, automation…).'),
    status: csv(z.nativeEnum(CommMessageStatus)).meta({ description: 'One or more message statuses, separated by commas.', example: 'FAILED,BOUNCED' }),
    campaign_id: z.string().uuid().optional().describe('Only messages of this campaign (UUID).'),
    contact_id: z.string().uuid().optional().describe('Only messages to this CRM contact (UUID).'),
    company_id: z.string().uuid().optional().describe('Only messages linked to this CRM company (UUID).'),
    project_id: z.string().uuid().optional().describe('Only messages linked to this project (UUID).'),
    from: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()).meta({ description: 'Created at or after this time: a date-time with offset, or a date (`YYYY-MM-DD`, from the start of that UTC day).', example: '2026-12-01' }),
    to: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()).meta({ description: 'Created at or before this time: a date-time with offset, or a date (`YYYY-MM-DD`, up to the end of that UTC day).', example: '2026-12-31' }),
    include_tests: boolish.describe('`true` also returns campaign test sends, which are hidden by default.'),
    archived: boolish.describe('`true` returns only archived messages; otherwise only active messages are returned.'),
});
export type MessageQuery = z.infer<typeof MessageQuerySchema>;

export const SendMessageSchema = z.object({
    channel: z.nativeEnum(CommChannel),
    to_address: z.string().max(254).optional(),
    to_name: z.string().max(160).optional(),
    contact_id: z.string().uuid().optional(),
    template_id: z.string().uuid().optional(),
    subject: z.string().max(300).optional(),
    body_html: z.string().max(500_000).optional(),
    body_text: z.string().max(100_000).optional(),
    sender_identity_id: z.string().uuid().optional(),
    kind: z.enum([CommMessageKind.CUSTOMER, CommMessageKind.TRANSACTIONAL]).optional(),
    company_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional(),
    scheduled_at: z.string().datetime().optional(),
    in_reply_to_message_id: z.string().uuid().optional(),
    send: z.boolean().optional(),
});
