import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { DocsPagesService } from '../services/pages.service';
import {
    AddPageLinkDto,
    AnalyticsQuery,
    AnalyticsQuerySchema,
    CreateCommentDto,
    CreatePageDto,
    DuplicatePageDto,
    MarkReviewedDto,
    MovePageDto,
    PageQuery,
    PageQuerySchema,
    RequireAckDto,
    RestoreVersionDto,
    SearchQuery,
    SearchQuerySchema,
    SetPagePermissionsDto,
    TrashQuery,
    TrashQuerySchema,
    UpdateCommentDto,
    UpdatePageDto,
} from '../dto/page.dto';
import { withUtf8Name } from '@/shared/utils/files/upload-filename.utils';

const PAGE_ID = { name: 'id', description: 'ID of the page (UUID).' };
const COMMENT_ID = { name: 'commentId', description: 'ID of the comment on this page (UUID).' };

@ApiTags('Docs · Pages')
@ApiBearerAuth()
@Controller('docs')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsPagesController {
    constructor(private readonly pages: DocsPagesService) { }

    @Get('home')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get the Docs home',
        description: [
            'Returns everything a Docs start page needs in one call, limited to pages you can read and excluding archived pages:',
            '',
            '- `favorites`: pages you starred (up to 20, by title).',
            '- `recent`: the last 8 distinct pages you viewed.',
            '- `recently_updated`: the 8 most recently updated pages.',
            '- `required_reading`: pages you were asked to acknowledge and have not yet, with `required_by` (up to 10).',
            '- `needs_review`: pages you own or review whose next review is overdue or due within 7 days (up to 10).',
            '- `spaces`: up to 12 readable, non-archived spaces, each with `page_count`.',
        ].join('\n'),
    })
    home(@CurrentOrg() ctx: OrgContext) {
        return this.pages.home(ctx);
    }

    @Get('search')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Search pages',
        description: [
            'Searches the pages you can read; archived pages are excluded. By default (`mode=auto`) the search is semantic: pages are ranked by meaning against the AI knowledge index (embeddings from the organization\'s OpenAI connection), so a question phrased in other words still finds the page. Each item has a `score` (cosine similarity) and the best matching passage as `snippet`.',
            '',
            'Keyword search (case-insensitive match in titles and Markdown, ordered by last update with title matches first, `snippet` around the first match, `score` null) runs with `mode=keyword`, or as the fallback when no OpenAI connection exists or nothing is indexed yet; then `fallback_reason` says why (`ai_not_configured`, `index_empty`, `ai_provider_error`, `ai_spend_limit_reached`). The response `mode` is `semantic` or `keyword`. Each item includes `title_match`.',
            '',
            'Narrow the search with `space_id`, `page_type`, `owner_id` and `updated_after`. The first page of every search is logged for search analytics (top and zero-result queries).',
        ].join('\n'),
    })
    search(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SearchQuerySchema)) query: SearchQuery) {
        return this.pages.search(ctx, query);
    }

    @Get('trash')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List archived or trashed pages',
        description: [
            'Lists pages you can read that are either in the Docs trash (`tab=deleted`, the default, newest deletion first) or archived (`tab=archived`, newest archive first).',
            '',
            'Filter by `space_id` and match titles with `search`. Trashed items include `deleted_by_membership_id`. Trashed pages can be brought back with the restore endpoint until the trash period ends; archived pages stay until they are unarchived.',
        ].join('\n'),
    })
    trashList(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TrashQuerySchema)) query: TrashQuery) {
        return this.pages.trashList(ctx, query);
    }

    @Get('analytics')
    @RequirePermission('docs.analytics.read')
    @ApiOperation({
        summary: 'Get Docs analytics',
        description: [
            'Content health and reader analytics over the last `days` days (default 30), computed on the non-archived pages you can read, optionally within one space.',
            '',
            '- `pages`: total, count per `page_type`, and how many are overdue for review.',
            '- `views`: total views, a daily series of views and unique readers, and the 10 most viewed pages.',
            '- `search`: the 10 most frequent queries and the 10 most frequent queries that returned nothing. Search statistics cover the whole organization and ignore `space_id`.',
            '- `acknowledgements`: requested and completed acknowledgements on those pages.',
        ].join('\n'),
    })
    analytics(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AnalyticsQuerySchema)) query: AnalyticsQuery) {
        return this.pages.analytics(ctx, query);
    }

    @Get('pages')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List pages',
        description: [
            'Returns a paginated list of pages you can read. A page is readable when its space is readable to you and the page has organization visibility, you own or created it, or a grant matches you, your teams, branches or roles. Organization-wide holders of `docs.spaces.manage` see every page.',
            '',
            'Archived pages are excluded unless `archived=true`. Filter by space, parent (`root` for top-level pages), page type, owner, review status or your favorites; `search` matches titles only.',
            '',
            'Sort with `order_by` set to `title`, `updated_at` (default), `created_at`, `next_review_at` or `sort_order`. Items carry the owner and space summary but not the page body.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PageQuerySchema)) query: PageQuery) {
        return this.pages.findAll(ctx, query);
    }

    @Get('pages/:id')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a page',
        description: [
            'Returns the full page, including `content_markdown`, owner, template, space and reviewers, plus:',
            '',
            '- `breadcrumbs` (ancestor pages from the top) and readable, non-archived `children`.',
            '- `cover_url`: a short-lived signed URL of the cover image, or `null`.',
            '- `my_level` (`VIEW`, `COMMENT`, `EDIT` or `MANAGE`) and a `can` object with `comment`, `edit`, `manage`, `archive` and `delete` flags.',
            '- `is_favorite`, `my_acknowledgement` (with `is_current` when you acknowledged the version readers must confirm), `backlink_count` and `comment_count`.',
            '',
            'Answers `404` `wiki_page_not_found` when the page does not exist or you cannot read it.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.findOne(ctx, id);
    }

    @Post('pages')
    @RequirePermission('docs.pages.create')
    @ApiOperation({
        summary: 'Create a page',
        description: [
            'Creates a page in a space, at the top level or under `parent_page_id`, and appends it as the last sibling. There is no draft step: the page is live as soon as it is created, and version 1 is recorded.',
            '',
            "With `template_id` (an organization or built-in template), the template supplies the body, page type and review interval unless you pass your own. Visibility defaults to the parent page, then to the space default; restricted child pages inherit the parent page's inheritable grants. The owner defaults to you.",
            '',
            '`[[Page title]]` references in the body become backlinks, and `attachment:` images are linked to the page. Records the `wiki_page.created` audit event and emits `docs.page.created`.',
            '',
            '**Errors.** `403` `wiki_access_denied` without edit access to the space; `400` `wiki_parent_other_space`, `membership_not_found`, `wiki_cover_not_found` or `wiki_customer_visible_not_allowed`; `403` `permission_denied` when setting `customer_visible` without `docs.pages.share_customers`; `404` `wiki_template_not_found`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreatePageDto) {
        return this.pages.create(ctx, dto);
    }

    @Patch('pages/:id')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Update a page',
        description: [
            'Saves changes to a page. Send only the fields you want to change; edits are live immediately. You need edit access to the page, and manage access to change `visibility`.',
            '',
            '**Versions.** A change to the title or body increases `current_version_number`. Consecutive saves by the same editor within 10 minutes, without a `change_summary`, update one history entry instead of creating a new one.',
            '',
            '**Conflicts.** Pass `base_version_number` (the version you started editing from). If the page has moved on, the save is rejected with `409` `wiki_page_version_conflict`, which includes the latest title, body, editor and the base version so you can merge. `409` `wiki_page_locked` means someone else holds the edit lock.',
            '',
            'Changing `customer_visible` needs `docs.pages.share_customers` (`403` `permission_denied`), and the space must allow customer-visible pages. Changing `review_interval_days` recalculates the next review date. `reviewer_ids` replaces the reviewer list. Records `wiki_page.updated` and emits `docs.page.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePageDto) {
        return this.pages.update(ctx, id, dto);
    }

    @Post('pages/:id/move')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Move a page',
        description: [
            'Moves a page, with all its sub-pages, to a new parent, to the top level (`parent_page_id: null`) or to another space, and places it at position `sort_order` among its new siblings (default: last). Siblings are renumbered without gaps, in both the old and new location.',
            '',
            'You need edit access to the page, to the new parent page and, when changing spaces, to the target space. Moving to another space without `parent_page_id` puts the page at the top level.',
            '',
            '**Errors.** `400` `wiki_page_cycle` when moving a page under itself or one of its descendants; `400` `wiki_parent_other_space` when the parent is not in the target space. Records `wiki_page.moved`, emits `docs.page.moved` and returns `{ success: true }`.',
        ].join('\n'),
    })
    move(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MovePageDto) {
        return this.pages.move(ctx, id, dto);
    }

    @Post('pages/:id/duplicate')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.create')
    @ApiOperation({
        summary: 'Duplicate a page',
        description: [
            'Creates a copy of a page you can read: its title, icon, page type and body. The copy is titled "<title> (copy)" unless you pass `title`, and is placed under the same parent in the same space unless you pass `parent_page_id` or `space_id`.',
            '',
            'With `include_children: true`, every readable, non-archived sub-page is copied recursively under the copy. Each copy is a new page (with its own version 1, owned by you) and follows the same rules and events as creating a page. Permissions, comments, cover and history are not copied.',
            '',
            'Returns the `id` and `title` of the top-level copy.',
        ].join('\n'),
    })
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DuplicatePageDto) {
        return this.pages.duplicate(ctx, id, dto);
    }

    @Post('pages/:id/attachments')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ description: 'The file to upload, as multipart form data in the `file` field (max 25 MB).', schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'Image, video, audio or any other file (max 25 MB).' } } } })
    @ApiOperation({
        summary: 'Upload a page attachment',
        description: [
            "Uploads a file for use in a page: a cover, an inline image, or a video, audio or file block. You need edit access to the page; the file is stored in the organization's files and linked to the page.",
            '',
            'Returns `document_id`, `src` (`attachment:<document_id>`), a short-lived signed `url` and `expires_at`. Put `src` in the Markdown body (for example `![Diagram](attachment:<document_id>)`) or set `cover_document_id` to `document_id` when updating the page.',
            '',
            'Attachments no longer referenced by the body or the cover are unlinked the next time the page is saved. Answers `400` `wiki_attachment_missing` without a file. Records `wiki_page.attachment_added`.',
        ].join('\n'),
    })
    uploadAttachment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: IncomingFile) {
        withUtf8Name(file);
        return this.pages.uploadAttachment(ctx, id, file);
    }

    @Get('pages/:id/attachments/:documentId/url')
    @ApiParam(PAGE_ID)
    @ApiParam({ name: 'documentId', description: "ID of the attached document (UUID): the `<document_id>` of an `attachment:` reference in the body, or the page's `cover_document_id`." })
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a signed attachment URL',
        description: 'Returns a short-lived signed `url` (with `expires_at`) for an image, file or the cover of a page you can read, suitable for an `<img src>`. Answers `404` `wiki_attachment_not_found` when the document is neither the cover nor an attachment of this page.',
    })
    attachmentUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('documentId', ParseUUIDPipe) documentId: string) {
        return this.pages.attachmentUrl(ctx, id, documentId);
    }

    @Post('pages/:id/reacknowledge')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Request acknowledgement again',
        description: [
            'Makes the current version the one readers must acknowledge, typically after a significant change. Earlier acknowledgements stop counting as current until readers confirm again. You need manage access to the page.',
            '',
            'Answers `400` `wiki_ack_not_required` when the page does not require acknowledgement. Records `wiki_page.reacknowledge_requested`, emits `docs.page.acknowledgement_requested` and returns the acknowledgement summary (`total`, `acknowledged`, `rows`).',
        ].join('\n'),
    })
    reacknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.requestReacknowledge(ctx, id);
    }

    @Post('pages/:id/archive')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.archive')
    @ApiOperation({
        summary: 'Archive a page',
        description: 'Archives a page: it leaves the tree, lists, search and the Docs home, but is never purged and can be unarchived at any time. Sub-pages are not archived. You need edit access to the page. Records `wiki_page.archived`, emits `docs.page.archived` and returns the updated page.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.setArchived(ctx, id, true);
    }

    @Post('pages/:id/unarchive')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.archive')
    @ApiOperation({
        summary: 'Unarchive a page',
        description: 'Returns an archived page to the tree, lists and search. You need edit access to the page. Records `wiki_page.unarchived`, emits `docs.page.unarchived` and returns the updated page.',
    })
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.setArchived(ctx, id, false);
    }

    @Post('pages/:id/trash')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.archive')
    @ApiOperation({
        summary: 'Move a page to trash',
        description: [
            'Moves a page and all its sub-pages to the Docs trash. They disappear from the tree, lists and search, and can be restored until the Docs trash period ends; after that a daily clean-up deletes them permanently.',
            '',
            'You need edit access to the page. Returns `success`, the number of `pages` trashed and `purge_at` (when they will be deleted for good, or `null` when the trash is never emptied automatically). Records `wiki_page.trashed` and emits `docs.page.trashed`.',
        ].join('\n'),
    })
    trash(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.trash(ctx, id);
    }

    @Post('pages/:id/restore')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.archive')
    @ApiOperation({
        summary: 'Restore a page from trash',
        description: [
            'Restores a trashed page together with the sub-pages that were trashed with it. If the parent page is still in the trash, the page comes back at the top level of its space. You need edit access to the page.',
            '',
            '**Errors.** `400` `wiki_page_not_trashed` when the page is not in the trash; `409` `wiki_space_trashed` when its space is in the trash (restore the space first). Records `wiki_page.restored_from_trash`, emits `docs.page.restored_from_trash` and returns `success` and the number of `pages` restored.',
        ].join('\n'),
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.restore(ctx, id);
    }

    @Delete('pages/:id')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.trash.manage')
    @ApiOperation({
        summary: 'Permanently delete a trashed page',
        description: [
            'Deletes a page that is already in the trash, with its sub-pages, versions, comments, grants and other page data. This cannot be undone.',
            '',
            "**Errors.** `404` `not_in_trash` when the page is not in the trash or not visible to you; `409` `legal_hold` while a legal hold is active in the organization's data retention settings. Records `wiki_page.purged` and returns `{ id, purged: true }`.",
        ].join('\n'),
    })
    purge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.purge(ctx, id);
    }

    // --- Versions --------------------------------------------------------------------------

    @Get('pages/:id/versions')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List page versions',
        description: 'Returns the version history of a page, newest first: `version_number`, `title`, `change_summary`, `restored_from_version_id`, `created_at` and the `author`. Bodies are not included; fetch one version to read its content. Consecutive autosaves by one editor are merged into a single entry, so version numbers can skip.',
    })
    versions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.versions(ctx, id);
    }

    @Get('pages/:id/versions/:n')
    @ApiParam(PAGE_ID)
    @ApiParam({ name: 'n', description: 'Version number (integer, starting at 1).', schema: { type: 'integer', minimum: 1 } })
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a page version',
        description: 'Returns one snapshot of a page, including its `title` and `content_markdown` as they were at that version. Answers `404` `wiki_version_not_found` when the number does not exist in the history.',
    })
    version(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('n', ParseIntPipe) n: number) {
        return this.pages.version(ctx, id, n);
    }

    @Post('pages/:id/versions/:n/restore')
    @ApiParam(PAGE_ID)
    @ApiParam({ name: 'n', description: 'Version number to restore (integer, starting at 1).', schema: { type: 'integer', minimum: 1 } })
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Restore a page version',
        description: [
            'Brings back the title and body of an earlier version. History is never rewritten: the restored content is saved as a new version that points to the one it came from, with `change_summary` or "Restored version <n>".',
            '',
            'You need edit access to the page. Answers `404` `wiki_version_not_found` for an unknown version. Records `wiki_page.version_restored`, emits `docs.page.updated` and returns the updated page.',
        ].join('\n'),
    })
    restoreVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('n', ParseIntPipe) n: number, @Body() dto: RestoreVersionDto) {
        return this.pages.restoreVersion(ctx, id, n, dto.change_summary);
    }

    // --- Permissions -----------------------------------------------------------------------

    @Get('pages/:id/permissions')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get page permissions',
        description: "Returns the page's `visibility`, `customer_visible`, your own `my_level`, and its `grants`. Each grant has `principal_type`, `principal_id`, `level`, `inherit` (whether sub-pages inherit it) and a readable `principal_label` (member, team, branch or role name).",
    })
    permissions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.permissions(ctx, id);
    }

    @Put('pages/:id/permissions')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Replace page permissions',
        description: [
            "Sets the page's `visibility` and replaces all of its grants with the list you send (an empty list removes them all). You need manage access to the page.",
            '',
            'With `ORGANIZATION` visibility everyone who can read the space can read the page; with any other visibility only the owner, the creator and matching grants can. Grants with `inherit: true` (the default) also apply to sub-pages.',
            '',
            'Answers `400` `reference_not_found` when a principal does not exist in the organization. Records `wiki_page.permissions_changed`, emits `docs.page.permissions_changed` and returns the new permissions.',
        ].join('\n'),
    })
    setPermissions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetPagePermissionsDto) {
        return this.pages.setPermissions(ctx, id, dto);
    }

    // --- Comments --------------------------------------------------------------------------

    @Get('pages/:id/comments')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List page comments',
        description: 'Returns every comment on the page that has not been deleted, oldest first, with the author. Replies carry `parent_comment_id`, inline comments carry the `block_id` they are anchored to, and resolved threads have `resolved_at`.',
    })
    comments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.comments(ctx, id);
    }

    @Post('pages/:id/comments')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Add a page comment',
        description: [
            'Adds a comment to a page, as a reply when `parent_comment_id` is set, or anchored to a block of the body with `block_id`. You need at least comment access to the page (`403` `wiki_access_denied`).',
            '',
            'Members listed in `mentions` and the page owner are passed on with the emitted `docs.page.commented` event. Answers `404` `wiki_comment_not_found` when the parent comment does not exist. Records `wiki_page.comment_added` and returns the comment with its author.',
        ].join('\n'),
    })
    addComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateCommentDto) {
        return this.pages.addComment(ctx, id, dto);
    }

    @Patch('pages/:id/comments/:commentId')
    @ApiParam(PAGE_ID)
    @ApiParam(COMMENT_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Edit a page comment',
        description: "Replaces the body of a comment you wrote and sets `edited_at`. Answers `403` `wiki_comment_not_author` for someone else's comment and `404` `wiki_comment_not_found` when it does not exist. Records `wiki_page.comment_edited`.",
    })
    updateComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: UpdateCommentDto) {
        return this.pages.updateComment(ctx, id, commentId, dto.body);
    }

    @Post('pages/:id/comments/:commentId/resolve')
    @ApiParam(PAGE_ID)
    @ApiParam(COMMENT_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Resolve a comment thread',
        description: 'Marks a comment as resolved, recording who resolved it and when. You need at least comment access to the page. Answers `404` `wiki_comment_not_found` when the comment does not exist. Records `wiki_page.comment_resolved`.',
    })
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.pages.resolveComment(ctx, id, commentId, true);
    }

    @Post('pages/:id/comments/:commentId/reopen')
    @ApiParam(PAGE_ID)
    @ApiParam(COMMENT_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Reopen a comment thread',
        description: 'Clears the resolved state of a comment. You need at least comment access to the page. Answers `404` `wiki_comment_not_found` when the comment does not exist. Records `wiki_page.comment_reopened`.',
    })
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.pages.resolveComment(ctx, id, commentId, false);
    }

    @Delete('pages/:id/comments/:commentId')
    @ApiParam(PAGE_ID)
    @ApiParam(COMMENT_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Delete a page comment',
        description: "Deletes a comment. Authors can delete their own comments; deleting someone else's needs manage access to the page (`403` `wiki_access_denied`). Replies to a deleted comment are kept. Records `wiki_page.comment_deleted` and returns `{ success: true }`.",
    })
    deleteComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.pages.deleteComment(ctx, id, commentId);
    }

    // --- Favorites, views, acknowledgements, reviews ---------------------------------------

    @Post('pages/:id/favorite')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Star a page',
        description: 'Adds the page to your favorites. Idempotent: starring a page twice has no further effect. Requires a member identity (`400` `membership_required`). Returns `{ is_favorite: true }`.',
    })
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.setFavorite(ctx, id, true);
    }

    @Delete('pages/:id/favorite')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Unstar a page',
        description: 'Removes the page from your favorites. Idempotent. Requires a member identity (`400` `membership_required`). Returns `{ is_favorite: false }`.',
    })
    unfavorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.setFavorite(ctx, id, false);
    }

    @Post('pages/:id/view')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Record a page view',
        description: 'Records that you viewed the page, for reader analytics and the "recent" list on the Docs home. Repeated views by the same member within 5 minutes count once, and unique readers are counted once per day. Returns `{ recorded: false }` when the view was collapsed or the caller has no member identity.',
    })
    view(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.recordView(ctx, id);
    }

    @Post('pages/:id/acknowledge')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Acknowledge a page',
        description: [
            'Confirms that you read the page at its current version. Works whether or not you were asked to; acknowledging again updates the version.',
            '',
            'If the acknowledgement was requested by an onboarding or other checklist run, that run item is completed too. Requires a member identity (`400` `membership_required`). Records `wiki_page.acknowledged`, emits `docs.page.acknowledged` and returns the acknowledgement.',
        ].join('\n'),
    })
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.acknowledge(ctx, id);
    }

    @Get('pages/:id/acknowledgements')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List page acknowledgements',
        description: 'Returns every requested or given acknowledgement of the page with the member, `required_by`, `acknowledged_at` and `is_current` (acknowledged at or after the version readers must confirm), plus `total` and `acknowledged` counts.',
    })
    acknowledgements(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.acknowledgements(ctx, id);
    }

    @Post('pages/:id/acknowledgements')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Request page acknowledgements',
        description: [
            'Asks members to confirm they read the page, optionally by `required_by`. Turns on `requires_acknowledgement` for the page; members already asked are skipped. The page then appears in their required reading on the Docs home.',
            '',
            'You need edit access to the page. Answers `400` `membership_not_found` for an unknown member. Records `wiki_page.acknowledgement_requested`, emits `docs.page.acknowledgement_requested` and returns the acknowledgement summary.',
        ].join('\n'),
    })
    requireAck(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequireAckDto) {
        return this.pages.requireAcknowledgement(ctx, id, dto);
    }

    @Post('pages/:id/review')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Mark a page as reviewed',
        description: [
            "Records a content review: sets `last_reviewed_at`, clears the stale flag and schedules `next_review_at` from now using the page's review interval (or clears it when there is none).",
            '',
            'The page owner and its reviewers can always do this; anyone else needs edit access (`403` `wiki_access_denied`). Optional `notes` are kept in the `wiki_page.reviewed` audit event. Emits `docs.page.reviewed` and returns the updated page.',
        ].join('\n'),
    })
    review(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkReviewedDto) {
        return this.pages.markReviewed(ctx, id, dto);
    }

    // --- Links -----------------------------------------------------------------------------

    @Get('pages/:id/links')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List page links and backlinks',
        description: [
            "Returns the page's links in two lists:",
            '',
            '- `outgoing`: records linked to this page (customers, deals, projects and other platform records) and pages it references with `[[Page title]]`. Linked pages include a `page` summary; links to pages you cannot read are left out.',
            '- `backlinks`: readable pages that reference this page, with their space.',
        ].join('\n'),
    })
    links(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.pages.links(ctx, id);
    }

    @Post('pages/:id/links')
    @ApiParam(PAGE_ID)
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Link a record to a page',
        description: 'Links a platform record (identified by `entity_type` and `entity_id`) to the page, with an optional `label`. Linking the same record again only updates the label. You need edit access to the page. Records `wiki_page.link_added`, emits `docs.page.linked` and returns the link.',
    })
    addLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddPageLinkDto) {
        return this.pages.addLink(ctx, id, dto);
    }

    @Delete('pages/:id/links/:linkId')
    @ApiParam(PAGE_ID)
    @ApiParam({ name: 'linkId', description: 'ID of the link on this page (UUID), from the `outgoing` list.' })
    @RequirePermission('docs.pages.update')
    @ApiOperation({
        summary: 'Remove a page link',
        description: 'Removes a record link from the page. You need edit access to the page. Answers `404` `wiki_link_not_found` when the link does not belong to this page. Page references written in the body are re-created from `[[...]]` on the next save. Records `wiki_page.link_removed`.',
    })
    removeLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('linkId', ParseUUIDPipe) linkId: string) {
        return this.pages.removeLink(ctx, id, linkId);
    }
}
