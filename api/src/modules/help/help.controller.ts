import { Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { HelpService } from './help.service';
import { HelpSearchQuery, HelpSearchSchema } from './dto/help.dto';

/**
 * The Guide (21) — public product documentation (no login): the help center at `/guide` in the web app, plus Markdown,
 * `llms.txt` and an Agent Skill for AI agents. Not to be confused with `/help/:orgSlug`, the knowledge base an organization
 * runs for its own customers (13 §6).
 */
@ApiTags('Public · Guide')
@Controller('guide')
@UseGuards(JwtGuard)
export class HelpController {
    constructor(private readonly help: HelpService) { }

    @Get('categories')
    @Public()
    @ApiOperation({
        summary: 'List Guide categories',
        description: 'Returns every Guide category that has at least one article, in display order, each with its `slug`, `title`, `description`, `article_count` and `articles` (`slug`, `title`, `summary` and the app `path` of the article). Public: no authentication needed.',
    })
    categories() {
        return this.help.categories();
    }

    @Get('categories/:slug')
    @Public()
    @ApiParam({ name: 'slug', description: 'Slug of the Guide category, for example `billing` or `crm`.' })
    @ApiOperation({
        summary: 'Get a Guide category',
        description: 'Returns one Guide category with its articles in display order, in the same shape as an entry of List Guide categories. `404` `guide_category_not_found` for an unknown slug or a category without articles.',
    })
    category(@Param('slug') slug: string) {
        return this.help.category(slug);
    }

    @Get('articles')
    @Public()
    @ApiOperation({
        summary: 'Search Guide articles',
        description: [
            'Full-text search over the Guide. Matches in the title weigh most, then keywords, then the summary, category and headings, then the body. Results are ranked by relevance and carry a `score` and a `snippet` of the body around the match.',
            '',
            'Without `q`, lists articles in display order instead (with `score` and `snippet` set to `null`). `category` limits either mode to one category; `limit` defaults to 10 (at most 50).',
        ].join('\n'),
    })
    search(@Query(new ZodValidationPipe(HelpSearchSchema)) q: HelpSearchQuery) {
        return this.help.search(q);
    }

    @Get('articles/:slug.md')
    @Public()
    @Header('Content-Type', 'text/markdown; charset=utf-8')
@ApiParam({ name: 'slug', description: 'Slug of the Guide article, for example `create-an-invoice`.' })
    @ApiProduces('text/markdown')
    @ApiOperation({
        summary: 'Get a Guide article as Markdown',
        description: 'Returns one article as a standalone Markdown document for AI agents and tools: title, summary, a line with the source URL and the related permission keys and MCP tools, then the body with every link made absolute. `404` `guide_article_not_found` for an unknown slug.',
    })
    articleMarkdown(@Param('slug') slug: string) {
        return this.help.articleMarkdown(slug);
    }

    @Get('articles/:slug')
    @Public()
@ApiParam({ name: 'slug', description: 'Slug of the Guide article, for example `create-an-invoice`.' })
    @ApiOperation({
        summary: 'Get a Guide article',
        description: [
            'Returns one article as JSON: its `title`, `summary`, Markdown `body`, `keywords`, the permission keys and MCP tools it covers, and its `category` (`slug`, `title`).',
            '',
            'Also includes the `headings` of the body (for a table of contents), `related` articles, the `previous` and `next` article in the category (or `null`), and the absolute `url` of the article in the web app. `404` `guide_article_not_found` for an unknown slug.',
        ].join('\n'),
    })
    article(@Param('slug') slug: string) {
        return this.help.article(slug);
    }

    @Get('llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the Guide llms.txt index',
        description: 'Returns an index of the whole Guide in the llms.txt format, for AI agents: a short product description, links to the app, the MCP server and the API reference, then every category with its articles, each linking to its own llms.txt URL.',
    })
    llms() {
        return this.help.llmsTxt();
    }

    @Get('llms-full.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the whole Guide as one document',
        description: 'Returns every Guide article in one Markdown document (llms-full.txt), grouped by category with absolute links, so an AI agent can load the complete product documentation in a single request.',
    })
    llmsFull() {
        return this.help.llmsFullTxt();
    }

    // Any Guide page URL + /llms.txt (the app domain proxies these paths here). Declared after the fixed routes above.
    @Get(':category/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
@ApiParam({ name: 'category', description: 'Slug of the Guide category, for example `billing` or `crm`.' })
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the llms.txt of a Guide category',
        description: "Returns one category in the llms.txt format: its title and description, a link to the category page and the whole Guide, and its articles with their llms.txt URLs. The app serves this at any Guide category URL plus `/llms.txt`. `404` `guide_category_not_found` for an unknown category.",
    })
    categoryLlms(@Param('category') category: string) {
        return this.help.categoryLlmsTxt(category);
    }

    @Get(':category/:slug/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
@ApiParam({ name: 'category', description: 'Slug of the Guide category, for example `billing` or `crm`.' })
    @ApiParam({ name: 'slug', description: 'Slug of the Guide article, for example `create-an-invoice`.' })
    @ApiProduces('text/plain')
    @ApiOperation({
        summary: 'Get the llms.txt of a Guide article',
        description: "Returns one article as Markdown with absolute links, followed by links to its category and the whole Guide. The app serves this at any Guide article URL plus `/llms.txt`. `404` `guide_article_not_found` when the article does not exist or is not in that category.",
    })
    articleLlms(@Param('category') category: string, @Param('slug') slug: string) {
        return this.help.articleLlmsTxt(category, slug);
    }

    @Get('skill.md')
    @Public()
    @Header('Content-Type', 'text/markdown; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="SKILL.md"')
    @ApiProduces('text/markdown')
    @ApiOperation({
        summary: 'Download the Guide Agent Skill',
        description: 'Downloads `SKILL.md`, an Agent Skill for Claude and other agents that load skills. It tells the agent when to consult the Guide, how to reach the live articles and the MCP tools, and lists every article with its llms.txt URL. The articles themselves stay online, so the skill does not go stale.',
    })
    skill() {
        return this.help.skillMd();
    }
}
