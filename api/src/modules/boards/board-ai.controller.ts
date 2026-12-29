import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BOARD_PERMS } from './services/boards-access.service';
import { BoardAiService } from './services/board-ai.service';
import { AiAskDto, AiAskSchema, AiGenerateDto, AiGenerateSchema, AiLintDto, AiLintFixDto, AiLintFixSchema, AiLintSchema, AiSummarizeDto, AiSummarizeSchema } from './dto/board-ai.dto';

const v = <T extends z.ZodTypeAny>(s: T) => new ZodValidationPipe(s);

/**
 * 21 §14 / §20 — AI on boards. Every route needs `boards.ai.use`; the board role decides the rest (the service checks it):
 * generate, summary written to the board and lint fixes need EDITOR; ask, summary (returned only) and lint need VIEWER.
 * Generation runs on the organization's own AI connection (400 `ai_not_connected` without one); lint needs no AI key.
 */
@ApiTags('Boards')
@ApiBearerAuth()
@Controller('boards/:id/ai')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardAiController {
    constructor(private readonly ai: BoardAiService) { }

    @Post('generate')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({ summary: 'Generate a diagram, wireframe or sticky notes from a prompt (and optional source material) as editable layers' })
    generate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiGenerateSchema)) dto: AiGenerateDto) {
        return this.ai.generate(ctx, id, dto);
    }

    @Post('summarize')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({ summary: 'Cluster sticky notes into themes, summarize and propose tasks (optionally write a summary block on the board)' })
    summarize(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiSummarizeSchema)) dto: AiSummarizeDto) {
        return this.ai.summarize(ctx, id, dto);
    }

    @Post('lint')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({ summary: 'Design lint: contrast, touch targets, spacing grid, off-token colours, structure (no AI key needed)' })
    lint(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiLintSchema)) dto: AiLintDto) {
        return this.ai.lint(ctx, id, dto);
    }

    @Post('lint/fix')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({ summary: 'Apply lint fixes (and optionally first suggestions) through the engine' })
    lintFix(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiLintFixSchema)) dto: AiLintFixDto) {
        return this.ai.lintFix(ctx, id, dto);
    }

    @Post('ask')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({ summary: 'Ask a question about the board (answered from its outline)' })
    ask(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiAskSchema)) dto: AiAskDto) {
        return this.ai.ask(ctx, id, dto);
    }
}
