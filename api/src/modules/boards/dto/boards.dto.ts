import { z } from 'zod';
import { BoardGeneralAccess, BoardKind, BoardPrincipalType, BoardRole, BoardTransferFormat, RecordEntityType } from 'generated/prisma';

const uuid = z.string().uuid();
const boolish = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
/** Node ids are OpenPencil scene ids (`<session>:<n>`). */
const nodeId = z.string().min(1).max(64);

// --- Boards ----------------------------------------------------------------------------------------------------

export const BOARD_TABS = ['mine', 'shared', 'favorites', 'recent', 'trash', 'templates', 'all'] as const;
/** Narrows the `shared` tab: shared with me (shares, spaces, projects) or public to the organization. */
export const BOARD_SHARED_ACCESS = ['all', 'direct', 'organization'] as const;

export const BoardListQuerySchema = z.object({
    /** My boards, Shared (by others: with me or public to the organization), Favorites, Recent, Trash, Templates (21 §12); `all` = everything I can open. */
    tab: z.enum(BOARD_TABS).default('all'),
    /** Only with tab=shared: `direct` = shared with me, my teams, spaces or projects; `organization` = public to the organization. */
    access: z.enum(BOARD_SHARED_ACCESS).default('all'),
    space_id: uuid.optional(),
    folder_id: z.union([uuid, z.literal('root')]).optional(),
    project_id: uuid.optional(),
    kind: z.nativeEnum(BoardKind).optional(),
    owner_membership_id: uuid.optional(),
    q: z.string().trim().max(200).optional(),
    /** Also match text inside boards (derived search index). */
    deep: boolish.optional(),
    sort: z.enum(['updated', 'created', 'title', 'viewed']).default('updated'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type BoardListQuery = z.infer<typeof BoardListQuerySchema>;

export const CreateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).default('Untitled board'),
    description: z.string().max(5000).nullish(),
    /** Defaults to the template's kind, or WHITEBOARD for a blank board. */
    kind: z.nativeEnum(BoardKind).optional(),
    /** Built-in template key (GET /boards/templates) or an organization template board id. */
    template: z.string().max(100).optional(),
    space_id: uuid.nullish(),
    folder_id: uuid.nullish(),
    project_id: uuid.nullish(),
    project_default_role: z.nativeEnum(BoardRole).nullish(),
});
export type CreateBoardDto = z.infer<typeof CreateBoardSchema>;

export const UpdateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(5000).nullish(),
    kind: z.nativeEnum(BoardKind).optional(),
    space_id: uuid.nullish(),
    folder_id: uuid.nullish(),
    project_id: uuid.nullish(),
    project_default_role: z.nativeEnum(BoardRole).nullish(),
    hand_drawn: z.boolean().optional(),
    /** Owner-only settings (21 §12). */
    editors_can_share: z.boolean().optional(),
    viewers_can_export: z.boolean().optional(),
    viewers_can_duplicate: z.boolean().optional(),
    /** Organization templates (boards.templates.manage). */
    is_template: z.boolean().optional(),
    template_category: z.string().max(60).nullish(),
});
export type UpdateBoardDto = z.infer<typeof UpdateBoardSchema>;

export const DuplicateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).optional(),
    space_id: uuid.nullish(),
    folder_id: uuid.nullish(),
});
export type DuplicateBoardDto = z.infer<typeof DuplicateBoardSchema>;

export const TransferBoardSchema = z.object({ membership_id: uuid });
export type TransferBoardDto = z.infer<typeof TransferBoardSchema>;

export const GeneralAccessSchema = z.object({
    general_access: z.nativeEnum(BoardGeneralAccess),
    general_access_role: z.enum([BoardRole.VIEWER, BoardRole.COMMENTER, BoardRole.EDITOR]).optional(),
    general_access_branch_id: uuid.nullish(),
});
export type GeneralAccessDto = z.infer<typeof GeneralAccessSchema>;

export const FavoriteSchema = z.object({ favorite: z.boolean() });

// --- Shares & access requests ----------------------------------------------------------------------------------

const ShareRole = z.enum([BoardRole.EDITOR, BoardRole.COMMENTER, BoardRole.VIEWER]);

export const CreateShareSchema = z.object({
    principal_type: z.nativeEnum(BoardPrincipalType),
    principal_id: uuid,
    role: ShareRole.default(BoardRole.VIEWER),
    expires_at: z.string().datetime({ offset: true }).nullish(),
    /** Optional note in the notification. */
    message: z.string().max(1000).optional(),
});
export type CreateShareDto = z.infer<typeof CreateShareSchema>;

export const UpdateShareSchema = z.object({
    role: ShareRole.optional(),
    expires_at: z.string().datetime({ offset: true }).nullish(),
});
export type UpdateShareDto = z.infer<typeof UpdateShareSchema>;

export const CreateAccessRequestSchema = z.object({
    message: z.string().max(1000).optional(),
    role: ShareRole.default(BoardRole.VIEWER),
});
export type CreateAccessRequestDto = z.infer<typeof CreateAccessRequestSchema>;

export const DecideAccessRequestSchema = z.object({ role: ShareRole.optional() });

// --- Content ---------------------------------------------------------------------------------------------------

export const DocumentQuerySchema = z.object({
    page: z.string().max(64).optional(),
    node: nodeId.optional(),
    depth: z.coerce.number().int().min(0).max(12).default(3),
});
export type DocumentQuery = z.infer<typeof DocumentQuerySchema>;

/** One OpenPencil tool call (GET /boards/tools lists the catalog with JSON schemas). */
export const ToolCallSchema = z.object({
    tool: z.string().min(1).max(64),
    args: z.record(z.string(), z.unknown()).default({}),
});
export type ToolCall = z.infer<typeof ToolCallSchema>;

/** Several tool calls applied as one atomic edit (one undo-free CRDT update, 21 §20). */
export const BatchSchema = z.object({ calls: z.array(ToolCallSchema).min(1).max(200) });
export type BatchDto = z.infer<typeof BatchSchema>;

export const CreateNodeSchema = z.object({
    type: z.enum(['FRAME', 'RECTANGLE', 'ELLIPSE', 'TEXT', 'LINE', 'STAR', 'POLYGON', 'SECTION', 'STICKY']),
    x: z.number().default(0),
    y: z.number().default(0),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    name: z.string().max(200).optional(),
    text: z.string().max(20000).optional(),
    /** Hex fill, e.g. #FFD43B. For STICKY: a palette name (yellow, blue, green, pink, orange, purple, gray). */
    color: z.string().max(32).optional(),
    parent_id: nodeId.optional(),
    page: z.string().max(64).optional(),
});
export type CreateNodeDto = z.infer<typeof CreateNodeSchema>;

export const UpdateNodeSchema = z.object({
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    name: z.string().max(200).optional(),
    text: z.string().max(20000).optional(),
    color: z.string().max(32).optional(),
    rotation: z.number().optional(),
    opacity: z.number().min(0).max(1).optional(),
    visible: z.boolean().optional(),
    locked: z.boolean().optional(),
});
export type UpdateNodeDto = z.infer<typeof UpdateNodeSchema>;

export const StickiesBulkSchema = z.object({
    /** One sticky per item; or pass `lines` (newline / CSV separated). */
    items: z.array(z.object({ text: z.string().max(2000), color: z.string().max(16).optional() })).max(200).optional(),
    lines: z.string().max(50000).optional(),
    color: z.string().max(16).default('yellow'),
    x: z.number().optional(),
    y: z.number().optional(),
    columns: z.number().int().min(1).max(20).default(5),
    parent_id: nodeId.optional(),
});
export type StickiesBulkDto = z.infer<typeof StickiesBulkSchema>;

export const ConnectorSchema = z.object({
    from_id: nodeId,
    to_id: nodeId,
    label: z.string().max(200).optional(),
});
export type ConnectorDto = z.infer<typeof ConnectorSchema>;

export const DiagramSchema = z.object({
    /** Mermaid flowchart (`flowchart LR` / `graph TD`) source. */
    source: z.string().min(1).max(100000),
    language: z.enum(['mermaid']).default('mermaid'),
    x: z.number().optional(),
    y: z.number().optional(),
    parent_id: nodeId.optional(),
});
export type DiagramDto = z.infer<typeof DiagramSchema>;

export const RenderSchema = z.object({
    node: nodeId.optional(),
    page: z.string().max(64).optional(),
    format: z.enum(['svg']).default('svg'),
});
export type RenderDto = z.infer<typeof RenderSchema>;

export const CodeQuerySchema = z.object({
    node: nodeId,
    framework: z.enum(['html', 'react', 'vue', 'svelte', 'tailwind']).default('react'),
});
export type CodeQuery = z.infer<typeof CodeQuerySchema>;

export const CreatePageSchema = z.object({ name: z.string().trim().min(1).max(120) });

// --- Comments --------------------------------------------------------------------------------------------------

export const CommentQuerySchema = z.object({
    filter: z.enum(['open', 'resolved', 'mine', 'mentions', 'all']).default('all'),
    page: z.string().max(64).optional(),
});
export type CommentQuery = z.infer<typeof CommentQuerySchema>;

export const CreateCommentSchema = z.object({
    body: z.string().trim().min(1).max(10000),
    parent_id: uuid.optional(),
    page_key: z.string().max(64).optional(),
    node_id: nodeId.optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    mentions: z.array(uuid).max(50).default([]),
});
export type CreateCommentDto = z.infer<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.object({ body: z.string().trim().min(1).max(10000) });
export const ResolveCommentSchema = z.object({ resolved: z.boolean().default(true) });
export const ReactionSchema = z.object({ emoji: z.string().min(1).max(16) });

// --- Versions --------------------------------------------------------------------------------------------------

export const CreateVersionSchema = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).optional(),
});
export type CreateVersionDto = z.infer<typeof CreateVersionSchema>;

// --- Links -----------------------------------------------------------------------------------------------------

export const CreateLinkSchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType),
    entity_id: uuid,
    node_id: nodeId.optional(),
    label: z.string().max(200).optional(),
});
export type CreateLinkDto = z.infer<typeof CreateLinkSchema>;

export const LinkQuerySchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType),
    entity_id: uuid,
});

// --- Spaces & folders ------------------------------------------------------------------------------------------

export const CreateSpaceSchema = z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).nullish(),
    icon: z.string().max(40).nullish(),
    color: z.string().max(20).nullish(),
    team_id: uuid.nullish(),
    branch_id: uuid.nullish(),
    project_id: uuid.nullish(),
    default_role: z.nativeEnum(BoardRole).default(BoardRole.EDITOR),
    members: z.array(z.object({ principal_type: z.nativeEnum(BoardPrincipalType), principal_id: uuid, role: z.nativeEnum(BoardRole).optional() })).max(200).default([]),
});
export type CreateSpaceDto = z.infer<typeof CreateSpaceSchema>;

export const UpdateSpaceSchema = CreateSpaceSchema.omit({ members: true }).partial().extend({ archived: z.boolean().optional() });
export type UpdateSpaceDto = z.infer<typeof UpdateSpaceSchema>;

export const SpaceMemberSchema = z.object({
    principal_type: z.nativeEnum(BoardPrincipalType),
    principal_id: uuid,
    role: z.enum([BoardRole.EDITOR, BoardRole.COMMENTER, BoardRole.VIEWER]).default(BoardRole.EDITOR),
});
export type SpaceMemberDto = z.infer<typeof SpaceMemberSchema>;

export const CreateFolderSchema = z.object({
    name: z.string().trim().min(1).max(120),
    space_id: uuid.nullish(),
    parent_id: uuid.nullish(),
});
export type CreateFolderDto = z.infer<typeof CreateFolderSchema>;

export const UpdateFolderSchema = z.object({ name: z.string().trim().min(1).max(120).optional(), parent_id: uuid.nullish(), sort_order: z.number().int().optional() });
export type UpdateFolderDto = z.infer<typeof UpdateFolderSchema>;

// --- Import / export -------------------------------------------------------------------------------------------

/** 21 §15 — formats a board can be imported from. */
export const BOARD_IMPORT_FORMATS = [
    BoardTransferFormat.FIG, BoardTransferFormat.SVG, BoardTransferFormat.MERMAID, BoardTransferFormat.CSV,
    BoardTransferFormat.DRAWIO, BoardTransferFormat.SKETCH, BoardTransferFormat.PEN, BoardTransferFormat.EXCALIDRAW,
] as const;
/** Formats that can also be added to an existing board (`board_id`); the others always create a new board. */
export const BOARD_IMPORT_INTO_FORMATS: readonly BoardTransferFormat[] = [BoardTransferFormat.SVG, BoardTransferFormat.MERMAID, BoardTransferFormat.CSV, BoardTransferFormat.EXCALIDRAW];

export const ImportSchema = z.object({
    format: z.enum(BOARD_IMPORT_FORMATS),
    /** Source Document (17). Or send the file as multipart `file` to POST /boards/imports/upload. */
    document_id: uuid.optional(),
    /** Text sources (Mermaid, CSV, SVG, draw.io XML, Excalidraw / .pen JSON) can be sent inline. A .sketch file needs document_id or an upload. */
    text: z.string().max(5_000_000).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    kind: z.nativeEnum(BoardKind).optional(),
    /** Import into an existing board (adds pages / content) instead of creating one. */
    board_id: uuid.optional(),
    space_id: uuid.nullish(),
    folder_id: uuid.nullish(),
});
export type ImportDto = z.infer<typeof ImportSchema>;

/** 21 §15 — formats a board can be exported as. CODE = Tailwind JSX (or plain JSX with code=jsx); TOKENS = W3C design tokens JSON. */
export const BOARD_EXPORT_FORMATS = [
    BoardTransferFormat.FIG, BoardTransferFormat.SVG, BoardTransferFormat.PNG, BoardTransferFormat.JPG, BoardTransferFormat.WEBP,
    BoardTransferFormat.PDF, BoardTransferFormat.PPTX, BoardTransferFormat.DRAWIO, BoardTransferFormat.HTML, BoardTransferFormat.CODE,
    BoardTransferFormat.TOKENS,
] as const;

export const ExportSchema = z.object({
    format: z.enum(BOARD_EXPORT_FORMATS),
    /** Export one page (scene page id). Without page / node: the whole document (PDF / PPTX / draw.io / .fig: every page; images, SVG, HTML, code: the first page). */
    page: z.string().max(64).optional(),
    /** Export one layer (frame, section, shape…). */
    node: nodeId.optional(),
    /** PNG / JPG / WEBP resolution multiplier (0.5–4, default 1). */
    scale: z.coerce.number().min(0.5).max(4).optional(),
    /** JPG / WEBP quality (1–100, default 90). */
    quality: z.coerce.number().int().min(1).max(100).optional(),
    /** CODE flavour: tailwind (default) or plain jsx. */
    code: z.enum(['tailwind', 'jsx']).optional(),
});
export type ExportDto = z.infer<typeof ExportSchema>;

// --- Settings --------------------------------------------------------------------------------------------------

export const UpdateBoardSettingsSchema = z.object({
    allow_organization_wide_boards: z.boolean().optional(),
    default_general_access: z.nativeEnum(BoardGeneralAccess).optional(),
    default_general_access_role: z.enum([BoardRole.VIEWER, BoardRole.COMMENTER, BoardRole.EDITOR]).optional(),
    checkpoint_retention_days: z.number().int().min(7).max(3650).optional(),
    max_editors_per_board: z.number().int().min(1).max(500).optional(),
});
export type UpdateBoardSettingsDto = z.infer<typeof UpdateBoardSettingsSchema>;

// --- Realtime room ---------------------------------------------------------------------------------------------

export const RoomJoinSchema = z.object({
    connection_id: z.string().min(1).max(100),
    peer_id: z.string().min(1).max(100).optional(),
    /** Presence shown to others (name, color); the membership comes from the credential. */
    name: z.string().max(120).optional(),
    color: z.string().max(20).optional(),
});
export type RoomJoinDto = z.infer<typeof RoomJoinSchema>;

export const RoomMessagesSchema = z.object({
    connection_id: z.string().min(1).max(100),
    /** This tab (tabs of one browser share the SSE connection): echoes carry it so the sender skips its own. */
    peer_id: z.string().min(1).max(100).optional(),
    messages: z.array(z.object({ ns: z.string().max(40), data: z.string().max(8 * 1024 * 1024), to: z.string().max(100).optional() })).min(1).max(100),
});
export type RoomMessagesDto = z.infer<typeof RoomMessagesSchema>;

export const RoomLeaveSchema = z.object({ connection_id: z.string().min(1).max(100), peer_id: z.string().min(1).max(100).optional() });
export type RoomLeaveDto = z.infer<typeof RoomLeaveSchema>;
