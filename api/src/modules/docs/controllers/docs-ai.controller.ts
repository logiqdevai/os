import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsAiService } from '../services/docs-ai.service';
import { AskDocsInput, AskDocsSchema } from '../dto/ai-transfer.dto';

/** 15 §6 — AI Q&A over the organization's pages (only pages the asker can read; organization's own AI key). */
@ApiTags('Docs · AI')
@ApiBearerAuth()
@Controller('docs/ai')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsAiController {
    constructor(private readonly ai: DocsAiService) { }

    @Post('ask')
    @HttpCode(200)
    @RequirePermission('docs.ai.query')
    @ApiOperation({
        summary: 'Ask the docs a question',
        description: [
            "Answers a question from the organization's pages, using only non-archived pages you can read (optionally within one space). The answer is written by the organization's own AI connection and cites its sources as `[1]`, `[2]`, which match the `citations` list (page, space, heading and excerpt).",
            '',
            'With embeddings available the search is semantic (`mode: semantic`); otherwise it falls back to keyword matching. Without an AI connection, or when the provider fails, `answer` is `null`, `ai_available` is `false`, `reason` explains why (for example `ai_not_configured`) and the best matching passages are still returned in `citations`.',
            '',
            'The first question in an organization with no index builds it on the fly. Each question is logged for search analytics, records `wiki_ai.question_answered` and emits `docs.ai.question_asked`.',
        ].join('\n'),
    })
    ask(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(AskDocsSchema)) dto: AskDocsInput) {
        return this.ai.ask(ctx, dto);
    }

    @Get('status')
    @RequirePermission('docs.ai.query')
    @ApiOperation({
        summary: 'Get the AI index status',
        description: 'Reports whether an AI connection is configured (`ai_configured`), which `mode` questions will use (`semantic` when embeddings exist, otherwise `keyword`), the number of indexed `chunks` and `embedded_chunks`, `indexed_pages` and `last_indexed_at`. Pages are re-indexed automatically whenever they are created, saved, moved or restored.',
    })
    status(@CurrentOrg() ctx: OrgContext) {
        return this.ai.status(ctx);
    }

    @Post('reindex')
    @HttpCode(200)
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Rebuild the AI index',
        description: "Re-indexes the non-archived pages you can read (up to 2,000): each page is split into chunks by heading, and changed chunks are embedded with the organization's AI connection when one is configured. Runs synchronously and returns `pages`, `chunks`, `embedded` and `ai_configured`. Use it after connecting an AI provider or changing the embedding model. Records `wiki_ai.reindexed`.",
    })
    reindex(@CurrentOrg() ctx: OrgContext) {
        return this.ai.reindex(ctx);
    }
}
