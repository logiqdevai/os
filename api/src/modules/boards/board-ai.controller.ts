import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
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

const BOARD_ID = 'ID of the board (UUID).';
const AI_ERRORS = '`400` `ai_not_connected` (the organization has no AI connection), `400` `ai_key_unreadable`, `400` `ai_spend_limit_reached`, `502` `ai_provider_error`';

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
    @ApiOperation({
        summary: 'Generate board content with AI',
        description: [
            "Uses the organization's AI connection to create editable content on the board from `prompt`, optionally based on `source_text` (a spec, a Prisma or SQL schema for an ER diagram, docker-compose or Terraform for an architecture diagram):",
            '',
            '- `diagram`: a Mermaid flowchart laid out as shapes and connectors inside a section.',
            '- `wireframe`: a UI screen built from frames and text.',
            '- `stickies`: `count` ideas (default 12) as sticky notes inside a section.',
            '',
            'The result goes at `x`, `y` on `page` (default the first page), or to the right of the existing content, and its name starts with `AI · `. A diagram or wireframe that fails to import is retried once. Returns `kind`, `node_id`, `title`, `name`, the created `node_ids` (diagrams and sticky notes), `model` and token `usage` with cost.',
            '',
            'Needs the Editor role (`403` `board_read_only`). Errors: ' + AI_ERRORS + ', `400` `board_ai_diagram_failed`, `400` `board_ai_wireframe_failed`. Records a `board.ai_generated` audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    generate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiGenerateSchema)) dto: AiGenerateDto) {
        return this.ai.generate(ctx, id, dto);
    }

    @Post('summarize')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({
        summary: 'Summarize sticky notes with AI',
        description: [
            'Reads the sticky notes and text on a page (`page`, default the first page), groups them into themes with AI and returns a `summary`, `themes` (each with a title, a summary and the `sticky_ids` it covers), `proposed_tasks`, `notes_read`, `model` and token `usage`. Tasks are only proposed, never created.',
            '',
            'With `write_to_board: true` a summary block is also added next to the content (its ID in `node_id`), which needs the Editor role. Errors: `400` `board_ai_nothing_to_summarize` when the page has no notes, ' + AI_ERRORS + '. Records a `board.ai_summarized` audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    summarize(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiSummarizeSchema)) dto: AiSummarizeDto) {
        return this.ai.summarize(ctx, id, dto);
    }

    @Post('lint')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({
        summary: 'Lint a design',
        description: "Checks a page (`page`, default the first page), or one layer and its children (`node`), against design rules such as colour contrast, touch target size, spacing and off-token colours. Returns `counts`, up to `limit` `issues` (rule, severity, message, node, suggestion and whether it is `fixable`) and the page's `spacing` and `colors` analysis. `preset` is `recommended` (default), `strict` or `accessibility`; `rules` narrows the check to specific rules. Runs in the board engine without AI, so it needs no AI connection and costs nothing.",
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    lint(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiLintSchema)) dto: AiLintDto) {
        return this.ai.lint(ctx, id, dto);
    }

    @Post('lint/fix')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({
        summary: 'Apply design lint fixes',
        description: "Applies the automatic fixes for design lint issues on a page, or only on the layers in `ids` and their children, optionally limited to some `rules`. With `suggestions: true` it also applies each issue's first suggestion (snap radius and spacing to the scale, raise small text, turn groups into frames, delete hidden layers). Needs the Editor role (`403` `board_read_only`); no AI connection is used. The changes are live for everyone with the board open. Records a `board.ai_lint_fixed` audit event.",
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    lintFix(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiLintFixSchema)) dto: AiLintFixDto) {
        return this.ai.lintFix(ctx, id, dto);
    }

    @Post('ask')
    @HttpCode(200)
    @RequirePermission(BOARD_PERMS.ai)
    @ApiOperation({
        summary: 'Ask AI about a board',
        description: "Answers a `question` about the board with AI, based on the board's text outline (very large outlines are cut off). Pass `page` to say which page you are looking at. Returns `answer`, `model` and token `usage` with cost. Errors: " + AI_ERRORS + '. Records a `board.ai_asked` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    ask(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(AiAskSchema)) dto: AiAskDto) {
        return this.ai.ask(ctx, id, dto);
    }
}
