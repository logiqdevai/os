import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { KnowledgeService } from './knowledge.service';
import { CsatService } from '../csat/csat.service';
import { ReorderDto } from '../tickets/dto/ticket-config.dto';
import {
    ArticleFeedbackDto,
    ArticleQuery,
    ArticleQuerySchema,
    CreateArticleDto,
    CreateKnowledgeCategoryDto,
    CsatSubmitDto,
    PublicArticleQuery,
    PublicArticleQuerySchema,
    RestoreVersionDto,
    UpdateArticleDto,
    UpdateKnowledgeCategoryDto,
} from './dto/knowledge.dto';

const CATEGORY_ID = { name: 'id', description: 'ID of the knowledge base category (UUID).' };
const ARTICLE_ID = { name: 'id', description: 'ID of the knowledge base article (UUID).' };

@ApiTags('Support · Knowledge base')
@ApiBearerAuth()
@Controller('support/knowledge')
@UseGuards(JwtGuard, PermissionsGuard)
export class KnowledgeController {
    constructor(private readonly kb: KnowledgeService) { }

    @Get('categories')
    @RequirePermission('support.knowledge.read')
    @ApiQuery({ name: 'archived', required: false, description: 'Send `true` to include archived categories. Default: only active categories.', schema: { type: 'string', enum: ['true', 'false'] } })
    @ApiOperation({
        summary: 'List knowledge base categories',
        description: 'Returns the help center categories in their display order, each with its parent, visibility, icon and the number of non-archived articles in it. Categories can be nested through `parent_category_id`.',
    })
    categories(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.kb.categories(ctx, archived === 'true');
    }

    @Post('categories')
    @RequirePermission('support.knowledge.update')
    @ApiOperation({
        summary: 'Create a knowledge base category',
        description: 'Adds a category at the end of the list; the slug is generated from the name and used in public help center URLs. The category `visibility` decides who can browse it: `PUBLIC` (anyone), `CUSTOMERS` (logged-in portal users) or `INTERNAL` (your team only). Records an audit event. Answers `404` `knowledge_category_not_found` for an unknown parent.',
    })
    createCategory(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateKnowledgeCategoryDto) {
        return this.kb.createCategory(ctx, dto);
    }

    @Post('categories/reorder')
    @RequirePermission('support.knowledge.update')
    @ApiOperation({
        summary: 'Reorder knowledge base categories',
        description: 'Sets the display order of categories to the order of `ids` and returns the active categories in their new order. Every ID must belong to the organization (`404` `knowledge_category_not_found`). Records an audit event.',
    })
    reorderCategories(@CurrentOrg() ctx: OrgContext, @Body() dto: ReorderDto) {
        return this.kb.reorderCategories(ctx, dto.ids);
    }

    @Patch('categories/:id')
    @RequirePermission('support.knowledge.update')
    @ApiParam(CATEGORY_ID)
    @ApiOperation({
        summary: 'Update a knowledge base category',
        description: 'Updates the fields you send and returns the category. The slug does not change with the name. Records an audit event. Answers `400` `knowledge_category_cycle` when the category is set as its own parent and `404` `knowledge_category_not_found` for an unknown category or parent.',
    })
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateKnowledgeCategoryDto) {
        return this.kb.updateCategory(ctx, id, dto);
    }

    @Post('categories/:id/archive')
    @RequirePermission('support.knowledge.archive')
    @ApiParam(CATEGORY_ID)
    @ApiOperation({
        summary: 'Archive a knowledge base category',
        description: 'Archives a category so it no longer appears in the help center. Only empty categories can be archived: when non-archived articles are still in it, the API answers `409` `knowledge_category_in_use` with their `count`; move them first. Records an audit event.',
    })
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.archiveCategory(ctx, id);
    }

    @Post('categories/:id/unarchive')
    @RequirePermission('support.knowledge.archive')
    @ApiParam(CATEGORY_ID)
    @ApiOperation({
        summary: 'Unarchive a knowledge base category',
        description: 'Makes an archived category active again and returns it. Records an audit event.',
    })
    unarchiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.unarchiveCategory(ctx, id);
    }

    @Get('articles')
    @RequirePermission('support.knowledge.read')
    @ApiOperation({
        summary: 'List knowledge base articles',
        description: [
            'Returns a paginated list of articles in every status and visibility, most recently updated first. Archived articles are only returned with `archived=true`.',
            '',
            '**Filters.** `status`, `visibility`, `category_id`, `project_id` (or `none` for articles that apply to every customer), `locale` and `is_faq`. `search` matches the title, summary and body (case-insensitive) and exact keywords.',
            '',
            '**Sorting.** `order_by` accepts `updated_at` (default), `created_at`, `title`, `view_count` and `published_at`.',
            '',
            'Each row includes the category, project, author, view and feedback counters. The response also has `status_counts`: the number of non-archived articles per status, for tabs.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ArticleQuerySchema)) q: ArticleQuery) {
        return this.kb.findAll(ctx, q);
    }

    @Get('articles/:id')
    @RequirePermission('support.knowledge.read')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Get a knowledge base article',
        description: 'Returns one article with its full body, category, project, author, source ticket, the last 50 versions (without body) and the last 20 feedback entries. `help_center_path` gives its public URL path when the article is published and `PUBLIC`, and is `null` otherwise. Answers `404` `knowledge_article_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.findOne(ctx, id);
    }

    @Post('articles')
    @RequirePermission('support.knowledge.create')
    @ApiOperation({
        summary: 'Create a knowledge base article',
        description: [
            'Creates an article as a `DRAFT` with version 1 and returns it. Publish it to show it in the help center, the customer portal and the AI assistant.',
            '',
            'Defaults: visibility `PUBLIC`, locale `en`, not an FAQ. The slug is generated from the title when omitted; keywords are stored in lowercase. Use `source_ticket_id` to record the ticket the article was written from.',
            '',
            'Records an audit event and publishes `support.knowledge_article.created`. **Errors.** `404` `knowledge_category_not_found`, `project_not_found` or `ticket_not_found` for unknown references; `409` `knowledge_slug_taken` when another article uses the slug in the same language, or `409` `knowledge_slug_in_trash` when the article holding it is in the trash.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateArticleDto) {
        return this.kb.create(ctx, dto);
    }

    @Patch('articles/:id')
    @RequirePermission('support.knowledge.update')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Update a knowledge base article',
        description: [
            'Updates the fields you send and returns the article. Changes to `title`, `summary` or `body` create a new version, with `change_note` stored on it. Consecutive edits by the same author within 10 minutes on an unpublished article update the latest version instead of adding one, unless a change note is given. Changes to a published article go live immediately.',
            '',
            'Changing the visibility of a published article needs `support.knowledge.publish` (`403` `permission_denied`). Records an audit event and publishes `support.knowledge_article.updated`. Answers `409` `knowledge_slug_taken` or `knowledge_slug_in_trash` when the new slug is in use.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateArticleDto) {
        return this.kb.update(ctx, id, dto);
    }

    @Post('articles/:id/submit-review')
    @RequirePermission('support.knowledge.update')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Submit an article for review',
        description: 'Moves a draft or archived article to `IN_REVIEW` so someone who can publish reviews it, and returns the article. Records an audit event and publishes `support.knowledge_article.review_requested`. Answers `400` `knowledge_article_published` when it is already published.',
    })
    submitReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.submitReview(ctx, id);
    }

    @Post('articles/:id/publish')
    @RequirePermission('support.knowledge.publish')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Publish an article',
        description: [
            'Publishes the current version of the article and returns it. You are recorded as the reviewer, and an archived article is unarchived. From now on it is served according to its visibility: `PUBLIC` in the public help center, `CUSTOMERS` in the customer portal, `INTERNAL` to your team only. Published articles are also used by the AI assistant.',
            '',
            'Records an audit event and publishes `support.knowledge_article.published`. Answers `400` `knowledge_article_empty` when the body is empty.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.publish(ctx, id);
    }

    @Post('articles/:id/unpublish')
    @RequirePermission('support.knowledge.publish')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Unpublish an article',
        description: 'Moves the article back to `DRAFT` and returns it; it disappears from the help center and the portal at once. Its content and versions are kept. Records an audit event and publishes `support.knowledge_article.unpublished`.',
    })
    unpublish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.unpublish(ctx, id);
    }

    @Post('articles/:id/archive')
    @RequirePermission('support.knowledge.archive')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Archive an article',
        description: 'Sets the article to `ARCHIVED`: it leaves the help center, the portal and the default article list (list it with `archived=true`). Archived articles are kept and can be unarchived at any time. Records an audit event.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.archive(ctx, id);
    }

    @Post('articles/:id/unarchive')
    @RequirePermission('support.knowledge.archive')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Unarchive an article',
        description: 'Brings an archived article back as a `DRAFT` and returns it. It stays out of the help center and the AI assistant until it is published again. Records an audit event and publishes `support.knowledge_article.unarchived`.',
    })
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.unarchive(ctx, id);
    }

    @Delete('articles/:id')
    @RequirePermission('support.knowledge.delete')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Delete an article',
        description: 'Moves the article to the Support trash. It leaves the help center, the portal and the AI assistant at once, and can be restored from the trash until the trash period ends; then it is permanently deleted with its versions and feedback. While it is in the trash its slug stays reserved.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.kb.remove(ctx, id);
    }

    @Get('articles/:id/versions/:version')
    @RequirePermission('support.knowledge.read')
    @ApiParam(ARTICLE_ID)
    @ApiParam({ name: 'version', description: 'Version number, starting at 1.', schema: { type: 'integer', minimum: 1 } })
    @ApiOperation({
        summary: 'Get an article version',
        description: 'Returns one saved version of an article with its title, summary, body, change note and author. Answers `404` `knowledge_version_not_found` when the version does not exist.',
    })
    version(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('version', ParseIntPipe) version: number) {
        return this.kb.version(ctx, id, version);
    }

    @Post('articles/:id/restore')
    @RequirePermission('support.knowledge.update')
    @ApiParam(ARTICLE_ID)
    @ApiOperation({
        summary: 'Restore an article version',
        description: 'Copies the title, summary and body of an earlier version into a new version with the note "Restored version N", and returns the article. History is never rewritten. On a published article the restored content goes live immediately. Answers `404` `knowledge_version_not_found`.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RestoreVersionDto) {
        return this.kb.restoreVersion(ctx, id, dto.version);
    }
}

const ORG_SLUG = { name: 'orgSlug', description: 'Slug of the organization whose help center to read.' };
const ARTICLE_SLUG = { name: 'slug', description: 'Slug of the published article.' };
const CSAT_TOKEN = { name: 'token', description: 'Rating token from the CSAT link sent to the customer (UUID).' };

/** Public help center and CSAT rating links (no login). Only PUBLIC, PUBLISHED content is served. */
@ApiTags('Public · Help center')
@Controller('help')
@UseGuards(JwtGuard)
export class HelpCenterController {
    constructor(
        private readonly kb: KnowledgeService,
        private readonly csat: CsatService,
    ) { }

    @Get('csat/:token')
    @Public()
    @ApiParam(CSAT_TOKEN)
    @ApiOperation({
        summary: 'Get a CSAT rating request',
        description: 'Returns what a rating page needs, without login: organization name and logo, the ticket reference and subject (when the rating is for a ticket), the scale (`STARS_5` or `THUMBS`), the question and thank-you text from the support settings, and whether the rating was already `submitted` or the link has `expired`. Answers `404` `csat_not_found` for an unknown token.',
    })
    csatPage(@Param('token', ParseUUIDPipe) token: string) {
        return this.csat.byToken(token);
    }

    @Post('csat/:token')
    @Public()
    @ApiParam(CSAT_TOKEN)
    @ApiOperation({
        summary: 'Submit a CSAT rating',
        description: [
            'Records the customer rating for a resolved ticket or conversation, without login. `rating` is 1 to 5; on the `THUMBS` scale only 1 (down) and 5 (up) are accepted.',
            '',
            'Records an audit event and publishes `support.csat.submitted`, or `support.csat.low_rating` when the rating is at or below the follow-up threshold in the support settings.',
            '',
            '**Errors.** `404` `csat_not_found`; `400` `csat_already_submitted` (a link can be used once); `410` `csat_expired`; `400` `csat_invalid` for a thumbs rating other than 1 or 5.',
        ].join('\n'),
    })
    csatSubmit(@Param('token', ParseUUIDPipe) token: string, @Body() dto: CsatSubmitDto) {
        return this.csat.submitByToken(token, dto.rating, dto.comment);
    }

    @Get(':orgSlug')
    @Public()
    @ApiParam(ORG_SLUG)
    @ApiOperation({
        summary: 'Get the help center home',
        description: 'Returns the public help center of an organization, without login: organization name, slug and logo; the `PUBLIC` categories that contain at least one published article, with counts; up to 10 FAQ articles; and the 8 most viewed articles. Answers `404` `help_center_not_found` for an unknown organization.',
    })
    home(@Param('orgSlug') orgSlug: string) {
        return this.kb.helpCenter(orgSlug);
    }

    @Get(':orgSlug/articles')
    @Public()
    @ApiParam(ORG_SLUG)
    @ApiOperation({
        summary: 'Search help center articles',
        description: 'Returns a paginated list of published `PUBLIC` articles, without login, in their configured order and then newest first. Filter by `category` (category slug), `locale` and `faq`; `search` matches the title, summary, body and exact keywords. Rows include the summary, category and feedback counters but not the body. Answers `404` `help_center_not_found`.',
    })
    articles(@Param('orgSlug') orgSlug: string, @Query(new ZodValidationPipe(PublicArticleQuerySchema)) q: PublicArticleQuery) {
        return this.kb.publicArticles(orgSlug, q);
    }

    @Get(':orgSlug/articles/:slug')
    @Public()
    @ApiParam(ORG_SLUG)
    @ApiParam(ARTICLE_SLUG)
    @ApiOperation({
        summary: 'Get a help center article',
        description: 'Returns a published `PUBLIC` article with its body (Markdown), SEO metadata and the related articles that are also public, without login. Each call increases the article `view_count`. Answers `404` `knowledge_article_not_found` when the article is missing, unpublished or not public.',
    })
    article(@Param('orgSlug') orgSlug: string, @Param('slug') slug: string) {
        return this.kb.publicArticle(orgSlug, slug);
    }

    @Post(':orgSlug/articles/:slug/feedback')
    @Public()
    @ApiParam(ORG_SLUG)
    @ApiParam(ARTICLE_SLUG)
    @ApiOperation({
        summary: 'Rate a help center article',
        description: 'Records whether a published public article was helpful, with an optional comment, and updates its helpful or not-helpful counter. No login needed. Send a stable `visitor_key` per visitor to count one vote per article: a repeated vote returns `duplicate: true` and changes nothing.',
    })
    feedback(@Param('orgSlug') orgSlug: string, @Param('slug') slug: string, @Body() dto: ArticleFeedbackDto) {
        return this.kb.feedback(orgSlug, slug, dto);
    }
}
