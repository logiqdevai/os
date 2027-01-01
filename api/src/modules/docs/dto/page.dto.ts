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
    @ApiProperty({ description: 'ID of the space the page belongs to (UUID). You need edit access to the space.' })
    @IsUUID()
    space_id: string;

    @ApiProperty({ required: false, description: 'ID of the parent page (UUID), in the same space. Omit to create a top-level page.' })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string;

    @ApiProperty({ required: false, description: 'ID of an organization or built-in template (UUID). Supplies the body, page type and review interval when you do not send them.' })
    @IsOptional()
    @IsUUID()
    template_id?: string;

    @ApiProperty({ example: 'Deployment runbook', required: false, description: 'Page title, up to 200 characters. Empty or omitted creates an untitled page.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    title?: string;

    @ApiProperty({ required: false, example: '📘', description: 'Page icon, usually a single emoji (up to 16 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    icon?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Cover image: the `document_id` returned by the upload page attachment endpoint. `null` removes the cover.' })
    @IsOptional()
    @IsUUID()
    cover_document_id?: string | null;

    @ApiProperty({ required: false, example: 50, description: 'Vertical focal point of the cover in percent, from 0 (top) to 100 (bottom). Defaults to 50.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    cover_position?: number;

    @ApiProperty({ enum: WikiPageType, required: false, description: 'Kind of page, used for filtering and analytics. Defaults to the template page type, then `GENERAL`.' })
    @IsOptional()
    @IsEnum(WikiPageType)
    page_type?: WikiPageType;

    @ApiProperty({ required: false, description: 'Page body in Markdown (up to 500,000 characters). Supports GFM tables, to-dos (`- [ ] item`), callouts (`> [!NOTE] text`), toggles (`<details>`), page references (`[[Page title]]`), mentions (`[@Name](mention:member/<membership_id>)`) and images (`![alt](attachment:<document_id>)`).' })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_CONTENT)
    content_markdown?: string;

    @ApiProperty({ enum: WikiVisibility, required: false, description: '`ORGANIZATION`: everyone who can read the space can read the page. Any other value restricts the page to its owner, creator and grants. Defaults to the parent page visibility, then the space default. Changing it on an existing page needs manage access.' })
    @IsOptional()
    @IsEnum(WikiVisibility)
    visibility?: WikiVisibility;

    @ApiProperty({ required: false, description: 'Membership ID of the page owner (UUID). Defaults to you on create. The owner always has manage access.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, example: 180, description: 'Review cadence in days (1 to 730). Sets `next_review_at`; owner and reviewers see the page when a review is due.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(730)
    review_interval_days?: number;

    @ApiProperty({ required: false, description: 'When `true`, readers are asked to confirm they read the current version.' })
    @IsOptional()
    @IsBoolean()
    requires_acknowledgement?: boolean;

    @ApiProperty({ required: false, description: 'Expose the page to customers (portal and help center). Needs `docs.pages.share_customers` and a space that allows customer-visible pages.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of the page reviewers (UUIDs). On update, replaces the current list.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    reviewer_ids?: string[];
}

export class UpdatePageDto extends PartialType(OmitType(CreatePageDto, ['space_id', 'parent_page_id', 'template_id'] as const)) {
    @ApiProperty({ required: false, description: 'Note stored on the new version (up to 500 characters). Sending one always starts a new history entry instead of merging with a recent autosave.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;

    @ApiProperty({ required: false, description: 'Version the editor started from. When the page has a newer version, the save is rejected with `409` `wiki_page_version_conflict` (with the latest content) instead of overwriting it.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    base_version_number?: number;
}

export class MovePageDto {
    @ApiProperty({ required: false, nullable: true, description: 'ID of the new parent page (UUID), or `null` for the top level. Omit to keep the current parent (unless the space changes).' })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string | null;

    @ApiProperty({ required: false, description: 'ID of another space to move the page and its sub-pages to (UUID). You need edit access to it.' })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false, example: 0, description: 'Zero-based position among the new siblings. Defaults to last.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    sort_order?: number;
}

export class DuplicatePageDto {
    @ApiProperty({ required: false, description: 'Title of the copy (1 to 200 characters). Defaults to the original title followed by " (copy)".' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    title?: string;

    @ApiProperty({ required: false, description: 'ID of the parent page for the copy (UUID), or `null` for the top level. Defaults to the parent of the original.' })
    @IsOptional()
    @IsUUID()
    parent_page_id?: string | null;

    @ApiProperty({ required: false, description: 'ID of the space for the copy (UUID). Defaults to the space of the original.' })
    @IsOptional()
    @IsUUID()
    space_id?: string;

    @ApiProperty({ required: false, description: 'Also copy every readable, non-archived sub-page, recursively. Defaults to `false`.' })
    @IsOptional()
    @IsBoolean()
    include_children?: boolean;
}

export class PageGrantDto {
    @ApiProperty({ enum: WikiPrincipalType, description: 'Who the grant is for: a member (`MEMBERSHIP`), a `TEAM`, a `DEPARTMENT`, a `BRANCH` or a `ROLE`.' })
    @IsEnum(WikiPrincipalType)
    principal_type: WikiPrincipalType;

    @ApiProperty({ description: 'ID of the member, team, department, branch or role (UUID).' })
    @IsUUID()
    principal_id: string;

    @ApiProperty({ enum: WikiPermissionLevel, description: '`VIEW` reads, `COMMENT` also comments, `EDIT` also edits, `MANAGE` also changes permissions. Edit levels are capped at `COMMENT` for people without `docs.pages.update`.' })
    @IsEnum(WikiPermissionLevel)
    level: WikiPermissionLevel;

    @ApiProperty({ required: false, description: 'Whether sub-pages inherit the grant. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    inherit?: boolean;
}

export class SetPagePermissionsDto {
    @ApiProperty({ enum: WikiVisibility, description: '`ORGANIZATION` makes the page readable to everyone who can read the space; any other value restricts it to the owner, creator and grants.' })
    @IsEnum(WikiVisibility)
    visibility: WikiVisibility;

    @ApiProperty({ type: [PageGrantDto], description: 'The complete list of grants. Replaces every existing grant; send an empty array to remove them all.' })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PageGrantDto)
    grants: PageGrantDto[];
}

@ApiSchema({ name: 'DocsCreateCommentDto' })
export class CreateCommentDto {
    @ApiProperty({ description: 'Comment text (1 to 10,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(10_000)
    body: string;

    @ApiProperty({ required: false, description: 'ID of the comment to reply to (UUID), on the same page.' })
    @IsOptional()
    @IsUUID()
    parent_comment_id?: string;

    @ApiProperty({ required: false, description: 'ID of the block in the page body the comment is anchored to (up to 80 characters). Omit for a page-level comment.' })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    block_id?: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of the members mentioned in the comment (UUIDs).' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentions?: string[];
}

@ApiSchema({ name: 'DocsUpdateCommentDto' })
export class UpdateCommentDto {
    @ApiProperty({ description: 'New comment text (1 to 10,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(10_000)
    body: string;
}

export class AddPageLinkDto {
    @ApiProperty({ enum: RecordEntityType, example: 'CRM_COMPANY', description: 'Type of the platform record to link.' })
    @IsEnum(RecordEntityType)
    entity_type: RecordEntityType;

    @ApiProperty({ description: 'ID of the record to link (UUID).' })
    @IsUUID()
    entity_id: string;

    @ApiProperty({ required: false, description: 'Optional display label for the link (up to 200 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    label?: string;
}

export class MarkReviewedDto {
    @ApiProperty({ required: false, description: 'Optional review notes (up to 2,000 characters), kept in the audit log.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}

export class RequireAckDto {
    @ApiProperty({ type: [String], description: 'Membership IDs of the members who must acknowledge the page (UUIDs). Members already asked are skipped.' })
    @IsArray()
    @IsUUID('all', { each: true })
    membership_ids: string[];

    @ApiProperty({ required: false, example: '2027-01-31T17:00:00Z', description: 'Deadline for the acknowledgement (ISO 8601 date-time). Also sets the page acknowledgement due date.' })
    @IsOptional()
    @IsDateString()
    required_by?: string;
}

@ApiSchema({ name: 'DocsRestoreVersionDto' })
export class RestoreVersionDto {
    @ApiProperty({ required: false, description: 'Note for the new version (up to 500 characters). Defaults to "Restored version <n>".' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;
}

export const PageQuerySchema = BaseListQuerySchema.extend({
    space_id: z.string().uuid().optional().describe('Only pages in this space (UUID).'),
    parent_page_id: z.string().optional().describe('Only direct children of this page (UUID). Use `root` for top-level pages.'),
    page_type: csv(z.nativeEnum(WikiPageType)).meta({ description: 'Only these page types, comma-separated.', example: 'POLICY,PROCEDURE' }),
    owner_id: z.string().uuid().optional().describe('Only pages owned by this membership (UUID).'),
    review: z.enum(['overdue', 'due_soon']).optional().describe('`overdue`: next review date has passed. `due_soon`: next review due within 14 days.'),
    archived: boolish.describe('`true` lists archived pages only. By default archived pages are excluded.'),
    favorites: boolish.describe('`true` lists only pages you starred.'),
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

export const SearchQuerySchema = BaseListQuerySchema.extend({
    q: z.string().trim().min(1).max(200).describe('Search text (1 to 200 characters): a question or words. Matched by meaning (semantic) or case-insensitively in titles and page bodies (keyword).'),
    mode: z.enum(['auto', 'semantic', 'keyword']).optional().default('auto').describe('`auto` (default) and `semantic` rank pages by meaning with the organization\'s OpenAI embeddings and fall back to keyword matching when no OpenAI connection exists or nothing is indexed yet; `keyword` matches the exact text only. The result\'s `mode` says which search ran.'),
    space_id: z.string().uuid().optional().describe('Only pages in this space (UUID).'),
    page_type: csv(z.nativeEnum(WikiPageType)).meta({ description: 'Only these page types, comma-separated.', example: 'RUNBOOK,FAQ' }),
    owner_id: z.string().uuid().optional().describe('Only pages owned by this membership (UUID).'),
    updated_after: z.string().datetime().optional().meta({ description: 'Only pages updated at or after this time (ISO 8601 date-time).', example: '2026-12-01T00:00:00Z' }),
});
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

export const TrashQuerySchema = BaseListQuerySchema.extend({
    tab: z.enum(['archived', 'deleted']).optional().default('deleted').describe('`deleted` (default) lists pages in the trash; `archived` lists archived pages.'),
    space_id: z.string().uuid().optional().describe('Only pages in this space (UUID).'),
});
export type TrashQuery = z.infer<typeof TrashQuerySchema>;

export const AnalyticsQuerySchema = z.object({
    space_id: z.string().uuid().optional().describe('Limit page and view statistics to this space (UUID).'),
    days: z.coerce.number().int().min(1).max(365).optional().default(30).describe('Length of the reporting window in days, counting back from now (1 to 365, default 30).'),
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
export const UpdateCommentSchema = z.object({
    id: z.string().uuid().describe('ID of the page.'),
    comment_id: z.string().uuid(),
    body: z.string().min(1).max(10_000),
});
export const SetPagePermissionsSchema = z.object({
    id: z.string().uuid(),
    visibility: z.nativeEnum(WikiVisibility).describe('ORGANIZATION: everyone who can read the space; any other value: only the owner, the creator and the grants.'),
    grants: z.array(z.object({
        principal_type: z.nativeEnum(WikiPrincipalType),
        principal_id: z.string().uuid(),
        level: z.nativeEnum(WikiPermissionLevel).describe('VIEW, COMMENT, EDIT or MANAGE.'),
        inherit: z.boolean().optional().describe('Sub-pages inherit the grant. Defaults to true.'),
    })).describe('The complete list of grants; replaces every existing grant. [] removes them all.'),
});
export const AddPageLinkSchema = z.object({
    id: z.string().uuid().describe('ID of the page.'),
    entity_type: z.nativeEnum(RecordEntityType).describe('Type of the platform record, e.g. CRM_COMPANY, PROJECT.'),
    entity_id: z.string().uuid(),
    label: z.string().max(200).optional(),
});
export const MarkReviewedSchema = z.object({
    id: z.string().uuid(),
    notes: z.string().max(2000).optional().describe('Review notes, kept in the audit log.'),
});
export const RequireAckSchema = z.object({
    id: z.string().uuid(),
    membership_ids: z.array(z.string().uuid()).describe('Members who must acknowledge the page. Members already asked are skipped.'),
    required_by: z.string().datetime({ offset: true }).optional(),
});
