import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { KnowledgeArticleStatus, KnowledgeVisibility } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const ArticleQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(KnowledgeArticleStatus).optional().describe('Only articles in this status.'),
    visibility: z.nativeEnum(KnowledgeVisibility).optional().describe('Only articles with this visibility.'),
    category_id: z.string().uuid().optional().describe('Only articles in this category.'),
    /** A project id, or "none" for articles that apply to every customer. */
    project_id: z.union([z.string().uuid(), z.literal('none')]).optional().meta({ description: 'Only articles about this project, or `none` for articles that apply to every customer.', example: 'none' }),
    locale: z.string().max(10).optional().meta({ description: 'Only articles in this language.', example: 'en' }),
    is_faq: boolish.describe('`true` for FAQ articles only, `false` to exclude them.'),
    archived: boolish.describe('`true` returns only archived articles; omitted or `false` returns only non-archived ones.'),
});
export type ArticleQuery = z.infer<typeof ArticleQuerySchema>;

export const PublicArticleQuerySchema = BaseListQuerySchema.extend({
    category: z.string().max(120).optional().meta({ description: 'Only articles in the category with this slug.', example: 'getting-started' }),
    locale: z.string().max(10).optional().meta({ description: 'Only articles in this language.', example: 'en' }),
    faq: boolish.describe('`true` for FAQ articles only, `false` to exclude them.'),
});
export type PublicArticleQuery = z.infer<typeof PublicArticleQuerySchema>;

export class CreateKnowledgeCategoryDto {
    @ApiProperty({ example: 'Getting started', description: 'Category name. The slug used in help center URLs is generated from it.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'Short description shown in the help center.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, description: 'Icon name shown next to the category.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    icon?: string;

    @ApiProperty({ required: false, enum: KnowledgeVisibility, description: 'Who can browse the category: `PUBLIC` (anyone), `CUSTOMERS` (portal users) or `INTERNAL` (your team).' })
    @IsOptional()
    @IsEnum(KnowledgeVisibility)
    visibility?: KnowledgeVisibility;

    @ApiProperty({ required: false, nullable: true, description: 'Parent category (ID), or `null` for a top-level category.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    parent_category_id?: string | null;
}

export class UpdateKnowledgeCategoryDto extends PartialType(CreateKnowledgeCategoryDto) { }

export class CreateArticleDto {
    @ApiProperty({ example: 'How to reset your password', description: 'Article title.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    title: string;

    @ApiProperty({ required: false, description: 'URL slug: lowercase letters, digits and dashes. Generated from the title when omitted. Unique per language.', example: 'reset-password' })
    @IsOptional()
    @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'Slug may contain lowercase letters, digits and dashes' })
    @MaxLength(120)
    slug?: string;

    @ApiProperty({ required: false, description: 'One or two sentences shown in article lists and search results.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    summary?: string;

    @ApiProperty({ description: 'Article body, in Markdown. Must not be empty to publish.' })
    @IsString()
    @MaxLength(200000)
    body: string;

    @ApiProperty({ required: false, nullable: true, description: 'Category (ID), or `null` for none.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    category_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project the article is about (ID). `null` means it applies to every customer. The AI assistant only uses a project article for conversations of that project.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, enum: KnowledgeVisibility, description: 'Who can read the article once published: `PUBLIC` (anyone, in the public help center), `CUSTOMERS` (portal users) or `INTERNAL` (your team). Default: `PUBLIC`.' })
    @IsOptional()
    @IsEnum(KnowledgeVisibility)
    visibility?: KnowledgeVisibility;

    @ApiProperty({ required: false, description: 'Show the article in the FAQ section of the help center. Default: `false`.' })
    @IsOptional()
    @IsBoolean()
    is_faq?: boolean;

    @ApiProperty({ required: false, example: 'en', description: 'Language code such as `en` or `en-US`. Default: `en`.' })
    @IsOptional()
    @Matches(/^[a-z]{2}(-[A-Z]{2})?$/)
    locale?: string;

    @ApiProperty({ required: false, type: [String], description: 'Search keywords, stored in lowercase. Replaces the list.', example: ['password', 'login'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    keywords?: string[];

    @ApiProperty({ required: false, type: [String], description: 'IDs of related articles shown under this one. Only those readers can see are displayed.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    related_article_ids?: string[];

    @ApiProperty({ required: false, description: 'SEO metadata for the public page: `meta_title`, `meta_description` and `canonical_url`.', example: { meta_title: 'Reset your password', meta_description: 'Steps to reset a forgotten password.' } })
    @IsOptional()
    @IsObject()
    seo?: Record<string, string>;

    @ApiProperty({ required: false, description: 'Ticket the article was written from (ID).' })
    @IsOptional()
    @IsUUID()
    source_ticket_id?: string;

    @ApiProperty({ required: false, description: 'Position in help center lists and the FAQ; lower comes first. Default: 0.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100000)
    sort_order?: number;
}

export class UpdateArticleDto extends PartialType(CreateArticleDto) {
    @ApiProperty({ required: false, description: 'Note stored with the new version, such as what changed. Always starts a new version.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_note?: string;
}

@ApiSchema({ name: 'SupportRestoreVersionDto' })
export class RestoreVersionDto {
    @ApiProperty({ description: 'Number of the version to restore.', example: 3 })
    @IsInt()
    @Min(1)
    version: number;
}

export class ArticleFeedbackDto {
    @ApiProperty({ description: '`true` when the article helped, `false` when it did not.' })
    @IsBoolean()
    is_helpful: boolean;

    @ApiProperty({ required: false, description: 'Optional comment from the reader.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;

    @ApiProperty({ required: false, description: 'Stable anonymous key for the visitor, such as a random ID kept in local storage. Only one vote per key and article is counted.' })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    visitor_key?: string;
}

export class CsatSubmitDto {
    @ApiProperty({ minimum: 1, maximum: 5, description: 'Rating from 1 (worst) to 5 (best). On the thumbs scale: 1 = thumbs down, 5 = thumbs up.' })
    @IsInt()
    @Min(1)
    @Max(5)
    rating: number;

    @ApiProperty({ required: false, description: 'Optional comment from the customer.' })
    @IsOptional()
    @IsString()
    @MaxLength(4000)
    comment?: string;
}

export const CreateArticleSchema = z.object({
    title: z.string().min(1).max(200),
    summary: z.string().max(500).optional(),
    body: z.string().max(200000),
    category_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional().describe('Project the article is about; omit for an article that applies to every customer'),
    visibility: z.nativeEnum(KnowledgeVisibility).optional(),
    is_faq: z.boolean().optional(),
    keywords: z.array(z.string()).optional(),
    source_ticket_id: z.string().uuid().optional(),
});
