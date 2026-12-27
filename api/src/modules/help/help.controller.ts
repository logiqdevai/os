import { Controller, Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { HelpService } from './help.service';
import { HelpSearchQuery, HelpSearchSchema } from './help.dto';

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
    @ApiOperation({ summary: 'Guide categories with their articles (title, summary, path)' })
    categories() {
        return this.help.categories();
    }

    @Get('categories/:slug')
    @Public()
    @ApiOperation({ summary: 'One Guide category with its articles' })
    category(@Param('slug') slug: string) {
        return this.help.category(slug);
    }

    @Get('articles')
    @Public()
    @ApiOperation({ summary: 'Search Guide articles (or list a category without q)' })
    search(@Query(new ZodValidationPipe(HelpSearchSchema)) q: HelpSearchQuery) {
        return this.help.search(q);
    }

    @Get('articles/:slug.md')
    @Public()
    @Header('Content-Type', 'text/markdown; charset=utf-8')
    @ApiOperation({ summary: 'One Guide article as Markdown with absolute links (for AI agents)' })
    articleMarkdown(@Param('slug') slug: string) {
        return this.help.articleMarkdown(slug);
    }

    @Get('articles/:slug')
    @Public()
    @ApiOperation({ summary: 'One Guide article: body (Markdown), headings, related, previous / next' })
    article(@Param('slug') slug: string) {
        return this.help.article(slug);
    }

    @Get('llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'llms.txt index of the Guide' })
    llms() {
        return this.help.llmsTxt();
    }

    @Get('llms-full.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'The whole Guide in one Markdown document' })
    llmsFull() {
        return this.help.llmsFullTxt();
    }

    // Any Guide page URL + /llms.txt (the app domain proxies these paths here). Declared after the fixed routes above.
    @Get(':category/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'llms.txt of one Guide category: its articles with their llms.txt URLs' })
    categoryLlms(@Param('category') category: string) {
        return this.help.categoryLlmsTxt(category);
    }

    @Get(':category/:slug/llms.txt')
    @Public()
    @Header('Content-Type', 'text/plain; charset=utf-8')
    @ApiOperation({ summary: 'llms.txt of one Guide article: the article as Markdown with absolute links' })
    articleLlms(@Param('category') category: string, @Param('slug') slug: string) {
        return this.help.articleLlmsTxt(category, slug);
    }

    @Get('skill.md')
    @Public()
    @Header('Content-Type', 'text/markdown; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="SKILL.md"')
    @ApiOperation({ summary: 'Agent Skill (SKILL.md) that teaches an AI agent to use the Guide' })
    skill() {
        return this.help.skillMd();
    }
}
