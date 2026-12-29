import { Injectable, OnModuleInit } from '@nestjs/common';
import { BoardKind, ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { BOARD_PERMS as P } from './services/boards-access.service';
import { BoardsService } from './services/boards.service';
import { BoardSharesService } from './services/board-shares.service';
import { BoardContentService } from './services/board-content.service';
import { BoardCommentsService } from './services/board-comments.service';
import { BoardVersionsService } from './services/board-versions.service';
import { BoardTransferService } from './services/board-transfer.service';
import { BoardSpacesService } from './services/board-spaces.service';
import {
    BatchSchema, BoardListQuerySchema, CodeQuerySchema, CommentQuerySchema, ConnectorSchema, CreateBoardSchema, CreateCommentSchema, CreateNodeSchema,
    CreateShareSchema, CreateVersionSchema, DiagramSchema, DocumentQuerySchema, DuplicateBoardSchema, ExportSchema, GeneralAccessSchema, ImportSchema,
    RenderSchema, StickiesBulkSchema, ToolCallSchema, UpdateBoardSchema, UpdateNodeSchema,
} from './dto/boards.dto';

const uuid = z.string().uuid();
const board = z.object({ board_id: uuid });

/**
 * 21 §21 — MCP tools for Boards: the same services, permission keys and board roles as REST. Agents read a board as
 * text (outline) or JSON, edit through the headless OpenPencil engine (members see the edits live), comment, version,
 * import and export. Sensitive: delete, sharing changes, exports and version restores.
 */
@Injectable()
export class BoardsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly boards: BoardsService,
        private readonly shares: BoardSharesService,
        private readonly content: BoardContentService,
        private readonly comments: BoardCommentsService,
        private readonly versions: BoardVersionsService,
        private readonly transfer: BoardTransferService,
        private readonly spaces: BoardSpacesService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BOARDS;
        const R = 'board';
        this.registry.registerMany([
            {
                name: 'boards_boards_list', description: 'List boards the caller can open. tab: mine | shared (boards of others shared with me or public to the organization; narrow with access: direct | organization) | favorites | recent | trash | templates | all; filter by kind, space, project; q searches titles (deep=true also searches text on the boards).',
                permission: P.read, module: M, resource_type: R, input: BoardListQuerySchema,
                handler: (ctx, args) => this.boards.list(ctx, args),
            },
            {
                name: 'boards_boards_get', description: 'Get one board: metadata, my role and capabilities, pages.',
                permission: P.read, module: M, resource_type: R, input: board,
                handler: (ctx, args) => this.boards.get(ctx, args.board_id),
            },
            {
                name: 'boards_boards_create', description: 'Create a board. kind: WHITEBOARD | DIAGRAM | DESIGN. template: a built-in key — whiteboards: brainstorm, mind-map, retrospective, workshop-agenda, kanban, swot, lean-canvas, business-model-canvas, okrs, competitive-analysis, sales-pipeline, account-plan, customer-journey, marketing-campaign, content-calendar, user-persona; diagrams: flowchart, architecture, user-flow, org-chart, sequence-diagram, erd; design: wireframe, mobile-app, landing-page, dashboard-wireframe, design-system, slide-deck; blank: blank-whiteboard, blank-diagram, blank-design — or an organization template board id (see boards_templates_list).',
                permission: P.create, module: M, resource_type: R, input: CreateBoardSchema,
                handler: (ctx, args) => this.boards.create(ctx, args),
            },
            {
                name: 'boards_boards_update', description: 'Rename a board or change its description, kind, space, folder or project.',
                permission: P.update, module: M, resource_type: R, input: board.extend({ changes: UpdateBoardSchema }),
                handler: (ctx, args) => this.boards.update(ctx, args.board_id, args.changes),
            },
            {
                name: 'boards_boards_duplicate', description: 'Duplicate a board (content and pages; not comments or sharing).',
                permission: P.create, module: M, resource_type: R, input: board.merge(DuplicateBoardSchema),
                handler: (ctx, { board_id, ...rest }) => this.boards.duplicate(ctx, board_id, rest),
            },
            {
                name: 'boards_boards_delete', description: 'Move a board to the trash (owner only; restorable).',
                permission: P.delete, module: M, resource_type: R, sensitive: true, input: board,
                handler: (ctx, args) => this.boards.trash(ctx, args.board_id),
            },
            {
                name: 'boards_templates_list', description: 'Template gallery: built-in templates (key, name, kind, category: Basics, Ideation, Meetings, Planning, Strategy, Sales, Marketing, Product, Flow, Engineering, Wireframes, Design) and the organization\'s template boards.',
                permission: P.read, module: M, resource_type: R, input: z.object({ kind: z.nativeEnum(BoardKind).optional() }),
                handler: (ctx, args) => this.boards.templates(ctx, args.kind),
            },
            {
                name: 'boards_spaces_list', description: 'List board spaces (team areas) the caller belongs to.',
                permission: P.read, module: M, resource_type: 'board_space', input: z.object({}),
                handler: (ctx) => this.spaces.list(ctx),
            },
            // --- Reading content ---
            {
                name: 'boards_content_outline', description: 'Read a board as text: pages, frames/sections, sticky notes, shapes and text with node ids. Start here before editing.',
                permission: P.read, module: M, resource_type: R, input: board, read_only: true,
                handler: (ctx, args) => this.content.outline(ctx, args.board_id),
            },
            {
                name: 'boards_content_get', description: 'Scene graph JSON of a page or a node subtree (depth limits nesting).',
                permission: P.read, module: M, resource_type: R, input: board.merge(DocumentQuerySchema), read_only: true,
                handler: (ctx, { board_id, ...q }) => this.content.document(ctx, board_id, q),
            },
            {
                name: 'boards_nodes_search', description: 'Find nodes on a board by name, type (STICKY, FRAME, TEXT, CONNECTOR…), text, or a CSS-like selector.',
                permission: P.read, module: M, resource_type: R, read_only: true,
                input: board.extend({ name: z.string().optional(), type: z.string().optional(), text: z.string().optional(), selector: z.string().optional(), limit: z.number().int().min(1).max(500).optional() }),
                handler: (ctx, { board_id, ...q }) => this.content.findNodes(ctx, board_id, q),
            },
            {
                name: 'boards_frame_render', description: 'Render a page or a node (frame) of a board as SVG.',
                permission: P.read, module: M, resource_type: R, input: board.merge(RenderSchema), read_only: true,
                handler: (ctx, { board_id, ...dto }) => this.content.render(ctx, board_id, dto),
            },
            {
                name: 'boards_code_get', description: 'Generated code for a design node: framework react | tailwind | vue | html.',
                permission: P.export, module: M, resource_type: R, input: board.merge(CodeQuerySchema), read_only: true,
                handler: (ctx, { board_id, ...q }) => this.content.code(ctx, board_id, q),
            },
            {
                name: 'boards_tools_list', description: 'The OpenPencil design tool catalog (names, descriptions, JSON schemas, whether a tool changes the document). Run them with boards_tools_run.',
                permission: P.read, module: M, resource_type: R, input: z.object({}), read_only: true,
                handler: () => this.content.tools(),
            },
            // --- Editing content ---
            {
                name: 'boards_tools_run', description: 'Run one OpenPencil tool on a board (e.g. create_shape, set_fill, set_layout, import_mermaid, find_nodes). Mutating tools need the Editor role; members see the change live.',
                permission: P.read, module: M, resource_type: R, input: board.merge(ToolCallSchema), read_only: false,
                handler: (ctx, { board_id, ...call }) => this.content.runTool(ctx, board_id, call),
            },
            {
                name: 'boards_nodes_batch', description: 'Apply several tool calls as one atomic edit (all or nothing).',
                permission: P.update, module: M, resource_type: R, input: board.merge(BatchSchema),
                handler: (ctx, { board_id, ...dto }) => this.content.batch(ctx, board_id, dto),
            },
            {
                name: 'boards_nodes_create', description: 'Create a node: FRAME, RECTANGLE, ELLIPSE, TEXT, SECTION, STICKY … at x/y with optional size, text and color (sticky colors: yellow, orange, red, pink, violet, blue, teal, green, gray).',
                permission: P.update, module: M, resource_type: R, input: board.merge(CreateNodeSchema),
                handler: (ctx, { board_id, ...dto }) => this.content.createNode(ctx, board_id, dto),
            },
            {
                name: 'boards_nodes_update', description: 'Move, resize, rename, recolor or change the text of a node.',
                permission: P.update, module: M, resource_type: R, input: board.extend({ node_id: z.string() }).merge(UpdateNodeSchema),
                handler: (ctx, { board_id, node_id, ...dto }) => this.content.updateNode(ctx, board_id, node_id, dto),
            },
            {
                name: 'boards_nodes_delete', description: 'Delete a node from a board.',
                permission: P.update, module: M, resource_type: R, input: board.extend({ node_id: z.string() }),
                handler: (ctx, args) => this.content.deleteNode(ctx, args.board_id, args.node_id),
            },
            {
                name: 'boards_stickies_add', description: 'Add many sticky notes at once (items with text and color, or newline-separated lines) laid out in a grid.',
                permission: P.update, module: M, resource_type: R, input: board.merge(StickiesBulkSchema),
                handler: (ctx, { board_id, ...dto }) => this.content.stickiesBulk(ctx, board_id, dto),
            },
            {
                name: 'boards_connectors_create', description: 'Connect two nodes with an arrow (optional label).',
                permission: P.update, module: M, resource_type: R, input: board.merge(ConnectorSchema),
                handler: (ctx, { board_id, ...dto }) => this.content.connector(ctx, board_id, dto),
            },
            {
                name: 'boards_diagram_create', description: 'Diagram-as-code: draw a Mermaid flowchart (graph TD / LR …) as real shapes and connectors on the board.',
                permission: P.update, module: M, resource_type: R, input: board.merge(DiagramSchema),
                handler: (ctx, { board_id, ...dto }) => this.content.diagram(ctx, board_id, dto),
            },
            {
                name: 'boards_pages_create', description: 'Add a page to a board.',
                permission: P.update, module: M, resource_type: R, input: board.extend({ name: z.string().min(1).max(120) }),
                handler: (ctx, args) => this.content.createPage(ctx, args.board_id, args.name),
            },
            // --- Comments ---
            {
                name: 'boards_comments_list', description: 'List comment threads on a board (filter: open | resolved | mine | mentions | all).',
                permission: P.read, module: M, resource_type: 'board_comment', input: board.merge(CommentQuerySchema),
                handler: (ctx, { board_id, ...q }) => this.comments.list(ctx, board_id, q),
            },
            {
                name: 'boards_comments_create', description: 'Comment on a board, pinned to a node (node_id) or a point (x, y), or reply to a thread (parent_id). mentions: membership ids.',
                permission: P.comment, module: M, resource_type: 'board_comment', input: board.merge(CreateCommentSchema),
                handler: (ctx, { board_id, ...dto }) => this.comments.create(ctx, board_id, dto),
            },
            {
                name: 'boards_comments_resolve', description: 'Resolve (or reopen) a comment thread.',
                permission: P.comment, module: M, resource_type: 'board_comment', input: board.extend({ comment_id: uuid, resolved: z.boolean().default(true) }),
                handler: (ctx, args) => this.comments.resolve(ctx, args.board_id, args.comment_id, args.resolved),
            },
            // --- Versions ---
            {
                name: 'boards_versions_list', description: 'Version history of a board (automatic checkpoints and named versions).',
                permission: P.read, module: M, resource_type: R, input: board,
                handler: (ctx, args) => this.versions.list(ctx, args.board_id),
            },
            {
                name: 'boards_versions_create', description: 'Save a named version of a board.',
                permission: P.update, module: M, resource_type: R, input: board.merge(CreateVersionSchema),
                handler: (ctx, { board_id, ...dto }) => this.versions.create(ctx, board_id, dto),
            },
            {
                name: 'boards_versions_restore', description: 'Restore a version (the current state is saved as a version first).',
                permission: P.update, module: M, resource_type: R, sensitive: true, input: board.extend({ version_id: uuid }),
                handler: (ctx, args) => this.versions.restore(ctx, args.board_id, args.version_id),
            },
            // --- Sharing ---
            {
                name: 'boards_shares_list', description: 'Who has access to a board (owner, general access, shares).',
                permission: P.read, module: M, resource_type: R, input: board,
                handler: (ctx, args) => this.shares.list(ctx, args.board_id),
            },
            {
                name: 'boards_shares_create', description: 'Share a board with a member, team, branch, project or service account as EDITOR, COMMENTER or VIEWER.',
                permission: P.share, module: M, resource_type: R, sensitive: true, input: board.merge(CreateShareSchema),
                handler: (ctx, { board_id, ...dto }) => this.shares.create(ctx, board_id, dto),
            },
            {
                name: 'boards_shares_delete', description: 'Remove a share from a board.',
                permission: P.share, module: M, resource_type: R, sensitive: true, input: board.extend({ share_id: uuid }),
                handler: (ctx, args) => this.shares.remove(ctx, args.board_id, args.share_id),
            },
            {
                name: 'boards_access_update', description: 'Change general access: RESTRICTED or ORGANIZATION (public to the organization, optional branch) with a role.',
                permission: P.share, module: M, resource_type: R, sensitive: true, input: board.merge(GeneralAccessSchema),
                handler: (ctx, { board_id, ...dto }) => this.boards.setGeneralAccess(ctx, board_id, dto),
            },
            // --- Import / export ---
            {
                name: 'boards_import_create', description: 'Import into a new board: FIG (Figma), SKETCH, PEN (OpenPencil), DRAWIO (draw.io / diagrams.net), EXCALIDRAW, SVG, MERMAID or CSV (rows become sticky notes). Binary files (FIG, SKETCH) come from a Document (document_id); text formats (DRAWIO XML, EXCALIDRAW / PEN JSON, SVG, MERMAID, CSV) can also be sent as text. SVG, MERMAID, CSV and EXCALIDRAW can be added to an existing board with board_id (needs edit access). Returns the board id and a fidelity report (counts, skipped and approximated elements).',
                permission: P.read, module: M, resource_type: R, input: ImportSchema,
                handler: (ctx, args) => this.transfer.import(ctx, args),
            },
            {
                name: 'boards_export_create', description: 'Export a board, saved as a Document on the board with a signed download path. format: FIG (Figma), SVG, PNG / JPG / WEBP (scale 0.5–4, quality 1–100 for JPG / WEBP), PDF and PPTX (whole board: every page, one PDF page / slide per top-level frame), DRAWIO, HTML, CODE (Tailwind JSX, or plain JSX with code=jsx) or TOKENS (variables and styles as W3C design token JSON). Target: page (page id) or node (layer id); default the whole board (images, SVG, HTML and code use the first page).',
                permission: P.export, module: M, resource_type: R, sensitive: true, input: board.merge(ExportSchema),
                handler: (ctx, { board_id, ...dto }) => this.transfer.export(ctx, board_id, dto),
            },
        ]);
    }
}
