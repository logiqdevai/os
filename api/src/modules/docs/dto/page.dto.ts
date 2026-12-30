import { ApiProperty, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { RecordEntityType, WikiPageType, WikiPermissionLevel, WikiPrincipalType, WikiVisibility } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

const MAX_CONTENT = 500_000;

/** Markdown dialect of a page body (the Notion-style editor reads and writes exactly this). */
const MARKDOWN_HINT = 'Markdown. Callout: "> [!NOTE] text" (also TIP, IMPORTANT, WARNING, CAUTION); toggle: <details><summary>Title</summary>body</details>; GFM tables; to-do: "- [ ] item"; link to a page: [[Page title]]; mention: [@Name](mention:member/<membership_id>); image: ![alt](attachment:<document_id>).';

export class CreatePageDto {
    @ApiProperty()
    @IsUUID()
    space_id: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    template_id?: string;

    @ApiProperty({ example: 'Deployment runbook', required: false, description: 'Empty = "Untitled" (Notion: a new page opens with the title focused)' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    title?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    icon?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Cover image: a document id returned by POST /docs/pages/:id/attachments (null removes it)' })
    @IsOptional()
    @IsUUID()
    cover_document_id?: string | null;

    @ApiProperty({ required: false, description: 'Vertical focal point of the cover, 0 (top) – 100 (bottom)' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    cover_position?: number;

    @ApiProperty({ enum: WikiPageType, required: false })
    @IsOptional()
    @IsEnum(WikiPageType)
    page_type?: WikiPageType;

    @ApiProperty({ required: false, description: 'Page body as Markdown' })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_CONTENT)
    content_markdown?: string;

    @ApiProperty({ enum: WikiVisibility, required: false })
    @IsOptional()
    @IsEnum(WikiVisibility)
    visibility?: WikiVisibility;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(730)
    review_interval_days?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    requires_acknowledgement?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    reviewer_ids?: string[];
}

export class UpdatePageDto extends PartialType(OmitType(CreatePageDto, ['space_id', 'parent_page_id', 'template_id'] as const)) {
    @ApiProperty({ required: false, description: 'Note stored on the new version' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;

    @ApiProperty({ required: false, description: 'Version the editor started from. When the page has a newer version, the save is rejected with 409 wiki_page_version_conflict (with the latest content) instead of overwriting it.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    base_version_number?: number;
}

export class MovePageDto {
    @ApiProperty({ required: false, nullable: true, description: 'New parent (null = top level)' })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string | null;

    @ApiProperty({ required: false, description: 'Move to another space' })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    @Min(0)
    sort_order?: number;
}

export class DuplicatePageDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    title?: string;

    @ApiProperty({ required: false, description: 'Duplicate under this parent (default: the same parent)' })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false, description: 'Also copy all sub-pages' })
    @IsOptional()
    @IsBoolean()
    include_children?: boolean;
}

export class PageGrantDto {
    @ApiProperty({ enum: WikiPrincipalType })
    @IsEnum(WikiPrincipalType)
    principal_type: WikiPrincipalType;

    @ApiProperty()
    @IsUUID()
    principal_id: string;

    @ApiProperty({ enum: WikiPermissionLevel })
    @IsEnum(WikiPermissionLevel)
    level: WikiPermissionLevel;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    inherit?: boolean;
}

export class SetPagePermissionsDto {
    @ApiProperty({ enum: WikiVisibility })
    @IsEnum(WikiVisibility)
    visibility: WikiVisibility;

    @ApiProperty({ type: [PageGrantDto] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PageGrantDto)
    grants: PageGrantDto[];
}

@ApiSchema({ name: 'DocsCreateCommentDto' })
export class CreateCommentDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(10_000)
    body: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    parent_comment_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    block_id?: string;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentions?: string[];
}

@ApiSchema({ name: 'DocsUpdateCommentDto' })
export class UpdateCommentDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(10_000)
    body: string;
}

export class AddPageLinkDto {
    @ApiProperty({ enum: RecordEntityType })
    @IsEnum(RecordEntityType)
    entity_type: RecordEntityType;

    @ApiProperty()
    @IsUUID()
    entity_id: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    label?: string;
}

export class MarkReviewedDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}

export class RequireAckDto {
    @ApiProperty({ type: [String], description: 'Membership ids that must acknowledge the page' })
    @IsArray()
    @IsUUID('all', { each: true })
    membership_ids: string[];

    @ApiProperty({ required: false })
    @IsOptional()
    @IsDateString()
    required_by?: string;
}

@ApiSchema({ name: 'DocsRestoreVersionDto' })
export class RestoreVersionDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;
}

export const PageQuerySchema = BaseListQuerySchema.extend({
    space_id: z.string().uuid().optional(),
    parent_page_id: z.string().optional(),
    page_type: csv(z.nativeEnum(WikiPageType)),
    owner_id: z.string().uuid().optional(),
    review: z.enum(['overdue', 'due_soon']).optional(),
    archived: boolish,
    favorites: boolish,
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

export const SearchQuerySchema = BaseListQuerySchema.extend({
    q: z.string().trim().min(1).max(200),
    space_id: z.string().uuid().optional(),
    page_type: csv(z.nativeEnum(WikiPageType)),
    owner_id: z.string().uuid().optional(),
    updated_after: z.string().datetime().optional(),
});
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

export const TrashQuerySchema = BaseListQuerySchema.extend({
    tab: z.enum(['archived', 'deleted']).optional().default('deleted'),
    space_id: z.string().uuid().optional(),
});
export type TrashQuery = z.infer<typeof TrashQuerySchema>;

export const AnalyticsQuerySchema = z.object({
    space_id: z.string().uuid().optional(),
    days: z.coerce.number().int().min(1).max(365).optional().default(30),
});
export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;

/** Zod twins for MCP tools. */
export const CreatePageSchema = z.object({
    space_id: z.string().uuid(),
    parent_page_id: z.string().uuid().optional(),
    template_id: z.string().uuid().optional(),
    title: z.string().max(200).optional().describe('Empty = Untitled'),
    icon: z.string().max(16).optional(),
    page_type: z.nativeEnum(WikiPageType).optional(),
    content_markdown: z.string().max(MAX_CONTENT).optional().describe(MARKDOWN_HINT),
    visibility: z.nativeEnum(WikiVisibility).optional(),
});
export const UpdatePageSchema = z.object({
    id: z.string().uuid(),
    title: z.string().max(200).optional(),
    icon: z.string().max(16).optional(),
    cover_document_id: z.string().uuid().nullable().optional(),
    cover_position: z.number().int().min(0).max(100).optional(),
    page_type: z.nativeEnum(WikiPageType).optional(),
    content_markdown: z.string().max(MAX_CONTENT).optional().describe(MARKDOWN_HINT),
    change_summary: z.string().max(500).optional(),
    base_version_number: z.number().int().min(1).optional(),
});

export const MovePageSchema = z.object({
    id: z.string().uuid(),
    parent_page_id: z.string().uuid().nullable().optional(),
    space_id: z.string().uuid().optional(),
    sort_order: z.number().int().min(0).optional(),
});
export const DuplicatePageSchema = z.object({
    id: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    parent_page_id: z.string().uuid().nullable().optional(),
    space_id: z.string().uuid().optional(),
    include_children: z.boolean().optional(),
});
export const ReplaceContentSchema = z.object({
    id: z.string().uuid(),
    edits: z.array(z.object({ old_str: z.string().min(1), new_str: z.string(), replace_all: z.boolean().optional() })).min(1).max(50),
    change_summary: z.string().max(500).optional(),
});
export const CreateCommentSchema = z.object({
    id: z.string().uuid(),
    body: z.string().min(1).max(10_000),
    parent_comment_id: z.string().uuid().optional(),
    block_id: z.string().max(80).optional(),
    mentions: z.array(z.string().uuid()).optional(),
});
