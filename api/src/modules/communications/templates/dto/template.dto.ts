import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CommChannel, CommTemplateCategory, CommTemplateKind, CommTemplateStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class TemplateContentDto {
    @ApiProperty({ required: false, example: 'Your project update, {{first_name}}', description: 'Email subject with optional `{{variables}}`. Required to publish an email template; ignored for SMS.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'Email preview text shown after the subject in most inboxes. Ignored for SMS.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    preheader?: string;

    @ApiProperty({ required: false, description: 'HTML body with `{{variables}}`, e.g. `{{first_name | there}}` with a fallback. Email only.' })
    @IsOptional()
    @IsString()
    @MaxLength(500_000)
    body_html?: string;

    @ApiProperty({ required: false, description: 'Plain-text body: the SMS text, or the text version of an email (generated from `body_html` when omitted).' })
    @IsOptional()
    @IsString()
    @MaxLength(100_000)
    body_text?: string;

    @ApiProperty({ required: false, description: 'Editor design state as a JSON object, stored with the version so a visual editor can reopen it. Not used for sending.' })
    @IsOptional()
    @IsObject()
    design?: Record<string, unknown>;

    @ApiProperty({ required: false, example: 'Updated pricing paragraph', description: 'Short note describing what changed in this version.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_note?: string;
}

@ApiSchema({ name: 'CommCreateTemplateDto' })
export class CreateTemplateDto extends TemplateContentDto {
    @ApiProperty({ example: 'Monthly newsletter', description: 'Template name, unique in the organization.' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'Internal description of when to use the template.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: CommChannel, description: 'Channel of the template: `EMAIL` or `SMS`. Cannot change after creation.' })
    @IsEnum(CommChannel)
    channel: CommChannel;

    @ApiProperty({ enum: CommTemplateKind, required: false, description: 'Where the template is used: `COMMUNICATION` (one-off messages), `CAMPAIGN`, `NOTIFICATION` or `SYSTEM`.' })
    @IsOptional()
    @IsEnum(CommTemplateKind)
    kind?: CommTemplateKind;

    @ApiProperty({ enum: CommTemplateCategory, required: false, description: 'Category for filtering and reporting. Messages sent with the template inherit it.' })
    @IsOptional()
    @IsEnum(CommTemplateCategory)
    category?: CommTemplateCategory;

    @ApiProperty({ required: false, example: 'en', description: 'Language code of the content. Defaults to `en`.' })
    @IsOptional()
    @IsString()
    @MaxLength(12)
    language?: string;

    @ApiProperty({ required: false, description: 'Sender identity used by default when the template is sent (UUID).' })
    @IsOptional()
    @IsUUID()
    default_sender_identity_id?: string;

    @ApiProperty({ required: false, description: 'Branch the template belongs to (UUID). Decides who sees it under branch-scoped permissions.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Whether the content is meant to be wrapped in the organization branded email layout. Stored with the template; defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    use_branded_layout?: boolean;
}

@ApiSchema({ name: 'CommUpdateTemplateDto' })
export class UpdateTemplateDto extends PartialType(CreateTemplateDto) { }

export class PreviewTemplateDto extends TemplateContentDto {
    @ApiProperty({ required: false, description: 'Template version to render (UUID) instead of the inline content.' })
    @IsOptional()
    @IsUUID()
    version_id?: string;

    @ApiProperty({ required: false, description: 'CRM contact whose data fills the variables (UUID). Sample data is used when omitted.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;
}

export const TemplateQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only templates of this channel.'),
    kind: z.nativeEnum(CommTemplateKind).optional().describe('Only templates of this kind.'),
    category: z.nativeEnum(CommTemplateCategory).optional().describe('Only templates in this category.'),
    status: z.nativeEnum(CommTemplateStatus).optional().describe('Only templates with this status: `DRAFT` (never published), `ACTIVE` (has a published version) or `ARCHIVED`.'),
    archived: boolish.describe('`true` returns only archived templates; otherwise only active templates are returned.'),
});
export type TemplateQuery = z.infer<typeof TemplateQuerySchema>;

export const TemplateContentSchema = z.object({
    subject: z.string().max(300).optional(),
    preheader: z.string().max(300).optional(),
    body_html: z.string().max(500_000).optional(),
    body_text: z.string().max(100_000).optional(),
    change_note: z.string().max(500).optional(),
});

export const CreateTemplateSchema = TemplateContentSchema.extend({
    name: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    channel: z.nativeEnum(CommChannel),
    kind: z.nativeEnum(CommTemplateKind).optional(),
    category: z.nativeEnum(CommTemplateCategory).optional(),
    language: z.string().max(12).optional(),
    default_sender_identity_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
});

export const UpdateTemplateSchema = CreateTemplateSchema.extend({
    design: z.record(z.string(), z.unknown()).optional().describe('Editor design state, stored with the version; not used for sending.'),
    use_branded_layout: z.boolean().optional().describe('Wrap the content in the organization branded email layout.'),
}).partial();
