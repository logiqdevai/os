import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { WikiPageType, WikiTemplateCategory } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

@ApiSchema({ name: 'DocsCreateTemplateDto' })
export class CreateTemplateDto {
    @ApiProperty({ example: 'Incident runbook', description: 'Template name (1 to 120 characters), shown in the gallery.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the template is for (up to 1,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, example: '🚨', description: 'Template icon, usually a single emoji (up to 16 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    icon?: string;

    @ApiProperty({ enum: WikiPageType, required: false, description: 'Page type given to pages created from the template.' })
    @IsOptional()
    @IsEnum(WikiPageType)
    page_type?: WikiPageType;

    @ApiProperty({ enum: WikiTemplateCategory, required: false, description: 'Gallery section the template appears in. Defaults to `OTHER`.' })
    @IsOptional()
    @IsEnum(WikiTemplateCategory)
    category?: WikiTemplateCategory;

    @ApiProperty({ required: false, description: 'Show the template among the featured templates, which are listed first.' })
    @IsOptional()
    @IsBoolean()
    is_featured?: boolean;

    @ApiProperty({ required: false, description: 'Template body in Markdown (up to 200,000 characters), copied into each new page. Same dialect as page bodies.' })
    @IsOptional()
    @IsString()
    @MaxLength(200_000)
    content_markdown?: string;

    @ApiProperty({ required: false, description: 'Offer the template only inside this space (UUID). Omit to offer it everywhere.' })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false, example: 365, description: 'Review interval in days (1 to 730) given to pages created from the template.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(730)
    default_review_interval_days?: number;
}

@ApiSchema({ name: 'DocsUpdateTemplateDto' })
export class UpdateTemplateDto extends PartialType(CreateTemplateDto) { }

export const TemplateQuerySchema = BaseListQuerySchema.extend({
    page_type: z.nativeEnum(WikiPageType).optional().describe('Only templates for this page type.'),
    category: z.nativeEnum(WikiTemplateCategory).optional().describe('Only templates in this gallery section.'),
    featured: boolish.describe('`true` for featured templates only, `false` for non-featured only.'),
    /** "system" = built-in gallery templates, "organization" = this organization's own. */
    source: z.enum(['system', 'organization']).optional().describe('`system` for built-in templates only, `organization` for your organization templates only. Both when omitted.'),
    space_id: z.string().uuid().optional().describe('Templates offered in this space (UUID) plus those offered everywhere.'),
    archived: boolish.describe('`true` lists archived templates only. By default archived templates are excluded.'),
});
export type TemplateQuery = z.infer<typeof TemplateQuerySchema>;

/** Zod twins of CreateTemplateDto / UpdateTemplateDto, for MCP tools. */
export const CreateTemplateSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(1000).optional(),
    icon: z.string().max(16).optional(),
    page_type: z.nativeEnum(WikiPageType).optional(),
    category: z.nativeEnum(WikiTemplateCategory).optional().describe('Gallery section. Defaults to OTHER.'),
    is_featured: z.boolean().optional(),
    content_markdown: z.string().max(200_000).optional().describe('Template body in Markdown, same dialect as page bodies.'),
    space_id: z.string().uuid().optional().describe('Offer the template only inside this space.'),
    default_review_interval_days: z.number().int().min(1).max(730).optional(),
});
export const UpdateTemplateSchema = CreateTemplateSchema.partial().extend({ id: z.string().uuid() });

/** Save an existing page as an organization template (Notion: "Save as template"). Name defaults to the page title. */
export const TemplateFromPageSchema = z.object({
    page_id: z.string().uuid().describe('ID of the page to save as a template (UUID). You must be able to read it.'),
    name: z.string().trim().min(1).max(120).optional().describe('Template name (1 to 120 characters). Defaults to the page title.'),
    description: z.string().max(1000).optional().describe('What the template is for (up to 1,000 characters).'),
    category: z.nativeEnum(WikiTemplateCategory).optional().describe('Gallery section. Defaults to `OTHER`.'),
    is_featured: z.boolean().optional().describe('Show the template among the featured templates.'),
    space_id: z.string().uuid().optional().describe('Offer the template only inside this space (UUID).'),
});
export type TemplateFromPageInput = z.infer<typeof TemplateFromPageSchema>;

export class TemplateFromPageDto {
    @ApiProperty({ description: 'ID of the page to save as a template (UUID).' }) @IsUUID() page_id: string;
    @ApiProperty({ required: false, description: 'Template name. Defaults to the page title.' }) @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
    @ApiProperty({ required: false, description: 'What the template is for.' }) @IsOptional() @IsString() @MaxLength(1000) description?: string;
    @ApiProperty({ enum: WikiTemplateCategory, required: false, description: 'Gallery section. Defaults to `OTHER`.' }) @IsOptional() @IsEnum(WikiTemplateCategory) category?: WikiTemplateCategory;
    @ApiProperty({ required: false, description: 'Show the template among the featured templates.' }) @IsOptional() @IsBoolean() is_featured?: boolean;
    @ApiProperty({ required: false, description: 'Offer the template only inside this space' }) @IsOptional() @IsUUID() space_id?: string;
}
