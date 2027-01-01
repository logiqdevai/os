import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { KnowledgeService } from './knowledge.service';
import { CsatService } from '../csat/csat.service';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ArticleFeedbackDto, CsatSubmitDto, PublicArticleQuery, PublicArticleQuerySchema } from './dto/knowledge.dto';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';

export const ORG_SLUG = { name: 'orgSlug', description: 'Slug of the organization whose help center to read.' };

export const ARTICLE_SLUG = { name: 'slug', description: 'Slug of the published article.' };

export const CSAT_TOKEN = { name: 'token', description: 'Rating token from the CSAT link sent to the customer (UUID).' };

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
