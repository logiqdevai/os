import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { BOARD_PERMS as P } from './services/boards-access.service';
import { BoardAiService } from './services/board-ai.service';
import { AiAskSchema, AiGenerateSchema, AiLintFixSchema, AiLintSchema, AiSummarizeSchema } from './dto/board-ai.dto';
import { boardIdInput } from './dto/board-id.schema';

/**
 * 21 §14 / §21 — AI tools on boards for agents: the same service, `boards.ai.use` key and board roles as REST
 * (generate / write a summary / lint fixes: EDITOR; ask / summary / lint: VIEWER). Generation and answers run on the
 * organization's own AI connection.
 */
@Injectable()
export class BoardAiMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly ai: BoardAiService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BOARDS;
        const R = 'board';
        this.registry.registerMany([
            {
                name: 'boards_ai_generate',
                description: 'Generate on a board with the organization\'s AI: kind "diagram" (Mermaid flowchart laid out as shapes; source_text may be a spec, Prisma/SQL schema → ER diagram, docker-compose/Terraform → architecture), "wireframe" (a UI screen as frames and text) or "stickies" (brainstormed sticky notes, count). The result is one editable block named "AI · …" placed right of the content (or at x/y). Needs the Editor role.',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiGenerateSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.ai.generate(ctx, board_id, dto),
            },
            {
                name: 'boards_diagram_generate',
                description: 'Generate a diagram from a prompt (and optional source_text: spec, Prisma/SQL schema, docker-compose, Terraform) with the organization\'s AI; same as boards_ai_generate with kind "diagram". Needs the Editor role.',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiGenerateSchema.omit({ kind: true, count: true })), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.ai.generate(ctx, board_id, { ...dto, kind: 'diagram' }),
            },
            {
                name: 'boards_ai_summarize',
                description: 'Cluster the sticky notes of a board page into themes, summarize them and propose follow-up tasks (returned only; create tasks separately after a person confirms). write_to_board=true also adds a summary block next to the content (Editor role).',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiSummarizeSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.ai.summarize(ctx, board_id, dto),
            },
            {
                name: 'boards_ai_lint',
                description: 'Lint a design page or layer: low contrast, small touch targets and text, off-grid spacing and radius, colours not bound to variables, structure hygiene; plus spacing and colour analysis. Returns issues with node ids and suggested fixes. No AI key needed.',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiLintSchema), read_only: true,
                handler: (ctx, { board_id, ...dto }) => this.ai.lint(ctx, board_id, dto),
            },
            {
                name: 'boards_ai_lint_fix',
                description: 'Apply lint fixes on a board (bind colours to matching variables, round to whole pixels; suggestions=true also applies first suggestions). ids = node ids from boards_ai_lint. Needs the Editor role.',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiLintFixSchema), read_only: false,
                handler: (ctx, { board_id, ...dto }) => this.ai.lintFix(ctx, board_id, dto),
            },
            {
                name: 'boards_ai_ask',
                description: 'Ask the organization\'s AI a question about a board ("explain this diagram", "what did we decide?"); answered from the board outline the caller can read.',
                permission: P.ai, module: M, resource_type: R, input: boardIdInput.merge(AiAskSchema), read_only: true,
                handler: (ctx, { board_id, ...dto }) => this.ai.ask(ctx, board_id, dto),
            },
        ]);
    }
}
