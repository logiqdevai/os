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
    tab: z.enum(BOARD_TABS).default('all').describe('Which list to return: `all` (everything you can open), `mine` (you own), `shared` (owned by others and reaching you), `favorites`, `recent` (viewed in the last 90 days), `trash` (your trashed boards) or `templates`.'),
    /** Only with tab=shared: `direct` = shared with me, my teams, spaces or projects; `organization` = public to the organization. */
    access: z.enum(BOARD_SHARED_ACCESS).default('all').describe('Only with `tab=shared`: `direct` for boards shared with you, your teams, spaces or projects; `organization` for boards public to the organization; `all` for both.'),
    space_id: uuid.optional().describe('Only boards in this space. Also includes template boards.'),
    folder_id: z.union([uuid, z.literal('root')]).optional().describe('Only boards in this folder, or `root` for boards outside any folder.'),
    project_id: uuid.optional().describe('Only boards linked to this project.'),
    kind: z.nativeEnum(BoardKind).optional().describe('Only boards of this kind.'),
    owner_membership_id: uuid.optional().describe('Only boards owned by this member (membership ID).'),
    q: z.string().trim().max(200).optional().describe('Case-insensitive search in the title and description.'),
    /** Also match text inside boards (derived search index). */
    deep: boolish.optional().describe('With `q`, also match text and layer names inside the boards.'),
    sort: z.enum(['updated', 'created', 'title', 'viewed']).default('updated').describe('`updated` (last edited first), `created` (newest first), `title` (A to Z) or `viewed` (your last view first; only boards you have viewed).'),
    page: z.coerce.number().int().min(1).default(1).describe('Page number, starting at 1.'),
    limit: z.coerce.number().int().min(1).max(100).default(30).describe('Boards per page (1–100).'),
});
export type BoardListQuery = z.infer<typeof BoardListQuerySchema>;

export const CreateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).default('Untitled board').describe('Board title.'),
    description: z.string().max(5000).nullish().describe('Optional description.'),
    /** Defaults to the template's kind, or WHITEBOARD for a blank board. */
    kind: z.nativeEnum(BoardKind).optional().describe('Board kind. Defaults to the kind of the template, or `WHITEBOARD` for a blank board.'),
    /** Built-in template key (GET /boards/templates) or an organization template board id. */
    template: z.string().max(100).optional().describe('Built-in template `key` from the template gallery, or the ID of an organization template board. Omit for a blank board.'),
    space_id: uuid.nullish().describe('Space to create the board in. You must be an editor of the space.'),
    folder_id: uuid.nullish().describe('Folder to create the board in: a folder of `space_id`, or one of your personal folders.'),
    project_id: uuid.nullish().describe('Project to link the board to. Its members get `project_default_role` on the board.'),
    project_default_role: z.nativeEnum(BoardRole).nullish().describe('Role that members of `project_id` get on the board. Default `EDITOR`; `OWNER` acts as `EDITOR`.'),
});
export type CreateBoardDto = z.infer<typeof CreateBoardSchema>;

export const UpdateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).optional().describe('Board title.'),
    description: z.string().max(5000).nullish().describe('Description; `null` clears it.'),
    kind: z.nativeEnum(BoardKind).optional().describe('Board kind.'),
    space_id: uuid.nullish().describe('Move the board to this space, or `null` to take it out of its space. Without `folder_id`, the board also leaves its folder.'),
    folder_id: uuid.nullish().describe('Move the board to this folder, or `null` for the top level.'),
    project_id: uuid.nullish().describe('Link the board to this project, or `null` to unlink it.'),
    project_default_role: z.nativeEnum(BoardRole).nullish().describe('Role that members of the linked project get on the board; `null` gives them none.'),
    hand_drawn: z.boolean().optional().describe('Render shapes in a hand-drawn style.'),
    /** Owner-only settings (21 §12). */
    editors_can_share: z.boolean().optional().describe('Owner only: editors may share the board and approve access requests.'),
    viewers_can_export: z.boolean().optional().describe('Owner only: viewers and commenters may export the board and generate code.'),
    viewers_can_duplicate: z.boolean().optional().describe('Owner only: viewers and commenters may duplicate the board.'),
    /** Organization templates (boards.templates.manage). */
    is_template: z.boolean().optional().describe('Publish the board as an organization template (needs `boards.templates.manage`).'),
    template_category: z.string().max(60).nullish().describe('Category shown in the template gallery (needs `boards.templates.manage`).'),
});
export type UpdateBoardDto = z.infer<typeof UpdateBoardSchema>;

export const DuplicateBoardSchema = z.object({
    title: z.string().trim().min(1).max(200).optional().describe('Title of the copy. Defaults to the original title followed by `(copy)`.'),
    space_id: uuid.nullish().describe('Space of the copy. Defaults to the space of the original; `null` for none.'),
    folder_id: uuid.nullish().describe('Folder of the copy. Defaults to the top level.'),
});
export type DuplicateBoardDto = z.infer<typeof DuplicateBoardSchema>;

export const TransferBoardSchema = z.object({ membership_id: uuid.describe('Membership ID of the active member who becomes the owner.') });
export type TransferBoardDto = z.infer<typeof TransferBoardSchema>;

export const GeneralAccessSchema = z.object({
    general_access: z.nativeEnum(BoardGeneralAccess).describe('`RESTRICTED`: only the owner, shares, space and project members. `ORGANIZATION`: every full member of the organization (or of `general_access_branch_id`).'),
    general_access_role: z.enum([BoardRole.VIEWER, BoardRole.COMMENTER, BoardRole.EDITOR]).optional().describe('Role that general access gives. Keeps the current role when omitted.'),
    general_access_branch_id: uuid.nullish().describe('With `ORGANIZATION`, limit general access to the members of this branch.'),
});
export type GeneralAccessDto = z.infer<typeof GeneralAccessSchema>;

export const FavoriteSchema = z.object({ favorite: z.boolean().describe('`true` adds the board to your favorites, `false` removes it.') });

// --- Shares & access requests ----------------------------------------------------------------------------------

const ShareRole = z.enum([BoardRole.EDITOR, BoardRole.COMMENTER, BoardRole.VIEWER]);

export const CreateShareSchema = z.object({
    principal_type: z.nativeEnum(BoardPrincipalType).describe('What `principal_id` identifies: a `MEMBER` (membership), `TEAM`, `BRANCH`, `PROJECT` (its members) or `SERVICE_ACCOUNT`.'),
    principal_id: uuid.describe('ID of the member, team, branch, project or service account.'),
    role: ShareRole.default(BoardRole.VIEWER).describe('Role on the board: `VIEWER` (read), `COMMENTER` (read and comment) or `EDITOR` (edit content).'),
    expires_at: z.string().datetime({ offset: true }).nullish().meta({ description: 'When the share stops giving access (ISO 8601 with offset). Omit or `null` for no expiry.', example: '2027-03-31T23:59:59Z' }),
    /** Optional note in the notification. */
    message: z.string().max(1000).optional().describe('Note included in the notification sent to the people reached.'),
});
export type CreateShareDto = z.infer<typeof CreateShareSchema>;

export const UpdateShareSchema = z.object({
    role: ShareRole.optional().describe('New role: `VIEWER`, `COMMENTER` or `EDITOR`.'),
    expires_at: z.string().datetime({ offset: true }).nullish().meta({ description: 'New expiry (ISO 8601 with offset); `null` removes it.', example: '2027-03-31T23:59:59Z' }),
});
export type UpdateShareDto = z.infer<typeof UpdateShareSchema>;

export const CreateAccessRequestSchema = z.object({
    message: z.string().max(1000).optional().describe('Note to the owner explaining why you need access.'),
    role: ShareRole.default(BoardRole.VIEWER).describe('Role you are asking for.'),
});
export type CreateAccessRequestDto = z.infer<typeof CreateAccessRequestSchema>;

export const DecideAccessRequestSchema = z.object({ role: ShareRole.optional().describe('Role to grant instead of the requested one.') });

// --- Content ---------------------------------------------------------------------------------------------------

export const DocumentQuerySchema = z.object({
    page: z.string().max(64).optional().describe('Only this page (page ID, as `page_key` in the page list).'),
    node: nodeId.optional().describe('Only the subtree of this node.'),
    depth: z.coerce.number().int().min(0).max(12).default(3).describe('How many levels of children to include (0–12).'),
});
export type DocumentQuery = z.infer<typeof DocumentQuerySchema>;

/** One OpenPencil tool call (GET /boards/tools lists the catalog with JSON schemas). */
export const ToolCallSchema = z.object({
    tool: z.string().min(1).max(64).describe('Tool name from the tool catalog, e.g. `create_shape`.'),
    args: z.record(z.string(), z.unknown()).default({}).describe('Tool arguments, as described by the `input_schema` of the tool.'),
});
export type ToolCall = z.infer<typeof ToolCallSchema>;

/** Several tool calls applied as one atomic edit (one undo-free CRDT update, 21 §20). */
export const BatchSchema = z.object({ calls: z.array(ToolCallSchema).min(1).max(200).describe('Tool calls to run in order (1–200). All apply, or none.') });
export type BatchDto = z.infer<typeof BatchSchema>;

export const CreateNodeSchema = z.object({
    type: z.enum(['FRAME', 'RECTANGLE', 'ELLIPSE', 'TEXT', 'LINE', 'STAR', 'POLYGON', 'SECTION', 'STICKY']).describe('Kind of node to create.'),
    x: z.number().default(0).describe('Horizontal position in canvas units.'),
    y: z.number().default(0).describe('Vertical position in canvas units.'),
    width: z.number().positive().optional().describe('Width. Shapes default to 200; text sizes to its content.'),
    height: z.number().positive().optional().describe('Height. Shapes default to 120; text sizes to its content.'),
    name: z.string().max(200).optional().describe('Layer name.'),
    text: z.string().max(20000).optional().describe('Text of a `TEXT` or `STICKY` node.'),
    /** Hex fill, e.g. #FFD43B. For STICKY: a palette name (yellow, blue, green, pink, orange, purple, gray). */
    color: z.string().max(32).optional().meta({ description: 'Hex fill, e.g. `#FFD43B`. For `STICKY`: a palette name (`yellow`, `blue`, `green`, `pink`, `orange`, `purple`, `gray`).', example: '#FFD43B' }),
    parent_id: nodeId.optional().describe('Create the node inside this frame, section or group.'),
    page: z.string().max(64).optional().describe('Page to create the node on. Defaults to the first page.'),
});
export type CreateNodeDto = z.infer<typeof CreateNodeSchema>;

export const UpdateNodeSchema = z.object({
    x: z.number().optional().describe('New horizontal position.'),
    y: z.number().optional().describe('New vertical position.'),
    width: z.number().positive().optional().describe('New width.'),
    height: z.number().positive().optional().describe('New height.'),
    name: z.string().max(200).optional().describe('New layer name.'),
    text: z.string().max(20000).optional().describe('New text of a text node, or body text of a sticky note or shape with text.'),
    color: z.string().max(32).optional().describe('Hex fill, or a palette name for sticky notes.'),
    rotation: z.number().optional().describe('Rotation in degrees.'),
    opacity: z.number().min(0).max(1).optional().describe('Opacity from 0 (transparent) to 1 (opaque).'),
    visible: z.boolean().optional().describe('Show or hide the node.'),
    locked: z.boolean().optional().describe('Lock or unlock the node against edits on the canvas.'),
});
export type UpdateNodeDto = z.infer<typeof UpdateNodeSchema>;

export const StickiesBulkSchema = z.object({
    /** One sticky per item; or pass `lines` (newline / CSV separated). */
    items: z.array(z.object({ text: z.string().max(2000).describe('Text of the sticky note.'), color: z.string().max(16).optional().describe('Palette colour of this sticky note. Defaults to `color`.') })).max(200).optional().describe('One sticky note per item (up to 200). Takes precedence over `lines`.'),
    lines: z.string().max(50000).optional().describe('Text split into sticky notes on new lines or semicolons; only the first comma-separated value of each line is kept.'),
    color: z.string().max(16).default('yellow').describe('Palette colour: `yellow`, `blue`, `green`, `pink`, `orange`, `purple` or `gray`.'),
    x: z.number().optional().describe('Left edge of the grid. Defaults to the right of the existing content.'),
    y: z.number().optional().describe('Top edge of the grid. Default 0.'),
    columns: z.number().int().min(1).max(20).default(5).describe('Sticky notes per row (1–20).'),
    parent_id: nodeId.optional().describe('Add the sticky notes inside this frame or section instead of on the first page.'),
});
export type StickiesBulkDto = z.infer<typeof StickiesBulkSchema>;

export const ConnectorSchema = z.object({
    from_id: nodeId.describe('Node the connector starts at.'),
    to_id: nodeId.describe('Node the connector ends at.'),
    label: z.string().max(200).optional().describe('Text shown on the connector.'),
});
export type ConnectorDto = z.infer<typeof ConnectorSchema>;

export const DiagramSchema = z.object({
    /** Mermaid flowchart (`flowchart LR` / `graph TD`) source. */
    source: z.string().min(1).max(100000).meta({ description: 'Mermaid flowchart source (`flowchart LR`, `graph TD`, …). Subgraphs are not supported.', example: 'flowchart LR\n  A[Lead] --> B[Proposal]\n  B --> C{Signed?}\n  C -->|yes| D[Project]' }),
    language: z.enum(['mermaid']).default('mermaid').describe('Diagram language. Only `mermaid` is supported.'),
    x: z.number().optional().describe('Horizontal position of the diagram.'),
    y: z.number().optional().describe('Vertical position of the diagram.'),
    parent_id: nodeId.optional().describe('Draw the diagram inside this frame or section.'),
});
export type DiagramDto = z.infer<typeof DiagramSchema>;

export const RenderSchema = z.object({
    node: nodeId.optional().describe('Render only this node.'),
    page: z.string().max(64).optional().describe('Page to render.'),
    format: z.enum(['svg']).default('svg').describe('Output format. Only `svg` is supported.'),
});
export type RenderDto = z.infer<typeof RenderSchema>;

export const CodeQuerySchema = z.object({
    node: nodeId.describe('Node to generate code for, usually a frame.'),
    framework: z.enum(['html', 'react', 'vue', 'svelte', 'tailwind']).default('react').describe('`react` (with CSS), `tailwind` (React with Tailwind classes), `vue` (single-file components), `svelte` (a `.svelte` component with its stylesheet) or `html`.'),
});
export type CodeQuery = z.infer<typeof CodeQuerySchema>;

export const CreatePageSchema = z.object({ name: z.string().trim().min(1).max(120).describe('Name of the new page.') });

// --- Comments --------------------------------------------------------------------------------------------------

export const CommentQuerySchema = z.object({
    filter: z.enum(['open', 'resolved', 'mine', 'mentions', 'all']).default('all').describe('`all`, `open` (unresolved), `resolved`, `mine` (threads you started) or `mentions` (threads that mention you).'),
    page: z.string().max(64).optional().describe('Only threads on this page.'),
});
export type CommentQuery = z.infer<typeof CommentQuerySchema>;

export const CreateCommentSchema = z.object({
    body: z.string().trim().min(1).max(10000).describe('Comment text.'),
    parent_id: uuid.optional().describe('Reply to this thread (the ID of its first comment).'),
    page_key: z.string().max(64).optional().describe('Page the thread is pinned to. Ignored for replies.'),
    node_id: nodeId.optional().describe('Node the thread is pinned to. Ignored for replies.'),
    x: z.number().optional().describe('Horizontal position of the pin. Ignored for replies.'),
    y: z.number().optional().describe('Vertical position of the pin. Ignored for replies.'),
    mentions: z.array(uuid).max(50).default([]).describe('Membership IDs of people to mention and notify (up to 50). IDs outside the organization are dropped.'),
});
export type CreateCommentDto = z.infer<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.object({ body: z.string().trim().min(1).max(10000).describe('New comment text.') });
export const ResolveCommentSchema = z.object({ resolved: z.boolean().default(true).describe('`true` resolves the thread, `false` reopens it.') });
export const ReactionSchema = z.object({ emoji: z.string().min(1).max(16).meta({ description: 'Emoji to toggle.', example: '👍' }) });

// --- Versions --------------------------------------------------------------------------------------------------

export const CreateVersionSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Version name, e.g. `Client review 1`.'),
    description: z.string().max(2000).optional().describe('What this version contains.'),
});
export type CreateVersionDto = z.infer<typeof CreateVersionSchema>;

// --- Links -----------------------------------------------------------------------------------------------------

export const CreateLinkSchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType).describe('Type of the record to link, e.g. `PROJECT`, `TASK` or `CRM_DEAL`.'),
    entity_id: uuid.describe('ID of the record.'),
    node_id: nodeId.optional().describe('Link the record to this node instead of the whole board.'),
    label: z.string().max(200).optional().describe('Label shown with the link.'),
});
export type CreateLinkDto = z.infer<typeof CreateLinkSchema>;

export const LinkQuerySchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType).describe('Type of the record, e.g. `PROJECT`, `TASK` or `CRM_DEAL`.'),
    entity_id: uuid.describe('ID of the record.'),
});

// --- Spaces & folders ------------------------------------------------------------------------------------------

export const CreateSpaceSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Space name.'),
    description: z.string().max(2000).nullish().describe('Optional description.'),
    icon: z.string().max(40).nullish().describe('Icon name shown with the space.'),
    color: z.string().max(20).nullish().describe('Colour shown with the space, e.g. a hex value.'),
    team_id: uuid.nullish().describe('Team the space belongs to.'),
    branch_id: uuid.nullish().describe('Branch the space belongs to.'),
    project_id: uuid.nullish().describe('Project the space belongs to.'),
    default_role: z.nativeEnum(BoardRole).default(BoardRole.EDITOR).describe('Role for members added without their own `role`. `OWNER` acts as `EDITOR`.'),
    members: z.array(z.object({
        principal_type: z.nativeEnum(BoardPrincipalType).describe('What `principal_id` identifies: `MEMBER`, `TEAM`, `BRANCH`, `PROJECT` or `SERVICE_ACCOUNT`.'),
        principal_id: uuid.describe('ID of the member, team, branch, project or service account.'),
        role: z.nativeEnum(BoardRole).optional().describe('Role on every board of the space. Defaults to `default_role`.'),
    })).max(200).default([]).describe('Initial members (up to 200). You are always added as an editor.'),
});
export type CreateSpaceDto = z.infer<typeof CreateSpaceSchema>;

export const UpdateSpaceSchema = CreateSpaceSchema.omit({ members: true }).partial().extend({ archived: z.boolean().optional().describe('`true` archives the space, `false` brings it back.') });
export type UpdateSpaceDto = z.infer<typeof UpdateSpaceSchema>;

export const SpaceMemberSchema = z.object({
    principal_type: z.nativeEnum(BoardPrincipalType).describe('What `principal_id` identifies: `MEMBER`, `TEAM`, `BRANCH`, `PROJECT` or `SERVICE_ACCOUNT`.'),
    principal_id: uuid.describe('ID of the member, team, branch, project or service account.'),
    role: z.enum([BoardRole.EDITOR, BoardRole.COMMENTER, BoardRole.VIEWER]).default(BoardRole.EDITOR).describe('Role on every board of the space.'),
});
export type SpaceMemberDto = z.infer<typeof SpaceMemberSchema>;

export const CreateFolderSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Folder name.'),
    space_id: uuid.nullish().describe('Space to create the folder in. Omit for a personal folder.'),
    parent_id: uuid.nullish().describe('Parent folder, in the same space or personal area. Omit for the top level.'),
});
export type CreateFolderDto = z.infer<typeof CreateFolderSchema>;

export const UpdateFolderSchema = z.object({
    name: z.string().trim().min(1).max(120).optional().describe('New folder name.'),
    parent_id: uuid.nullish().describe('New parent folder; `null` for the top level.'),
    sort_order: z.number().int().optional().describe('Position among sibling folders (lower first).'),
});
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
    format: z.enum(BOARD_IMPORT_FORMATS).describe('Format of the source: `FIG`, `SKETCH`, `PEN`, `DRAWIO`, `EXCALIDRAW`, `SVG`, `MERMAID` or `CSV`.'),
    /** Source Document (17). Or send the file as multipart `file` to POST /boards/imports/upload. */
    document_id: uuid.optional().describe('Document to import from. Alternatively upload the file to the upload endpoint.'),
    /** Text sources (Mermaid, CSV, SVG, draw.io XML, Excalidraw / .pen JSON) can be sent inline. A .sketch file needs document_id or an upload. */
    text: z.string().max(5_000_000).optional().describe('Inline source for text formats (Mermaid, CSV, SVG, draw.io XML, Excalidraw or .pen JSON). `FIG` and `SKETCH` need `document_id` or an upload.'),
    title: z.string().trim().min(1).max(200).optional().describe('Title of the new board. Defaults to the source file name.'),
    kind: z.nativeEnum(BoardKind).optional().describe('Kind of the new board. Defaults by format.'),
    /** Import into an existing board (adds pages / content) instead of creating one. */
    board_id: uuid.optional().describe('Add the content to this existing board instead of creating one. Only for `SVG`, `MERMAID`, `CSV` and `EXCALIDRAW`.'),
    space_id: uuid.nullish().describe('Space of the new board.'),
    folder_id: uuid.nullish().describe('Folder of the new board.'),
});
export type ImportDto = z.infer<typeof ImportSchema>;

/** 21 §15 — formats a board can be exported as. CODE = Tailwind JSX (or plain JSX with code=jsx); TOKENS = W3C design tokens JSON. */
export const BOARD_EXPORT_FORMATS = [
    BoardTransferFormat.FIG, BoardTransferFormat.SVG, BoardTransferFormat.PNG, BoardTransferFormat.JPG, BoardTransferFormat.WEBP,
    BoardTransferFormat.PDF, BoardTransferFormat.PPTX, BoardTransferFormat.DRAWIO, BoardTransferFormat.HTML, BoardTransferFormat.CODE,
    BoardTransferFormat.TOKENS,
] as const;

export const ExportSchema = z.object({
    format: z.enum(BOARD_EXPORT_FORMATS).describe('Output format. `CODE` is Tailwind JSX (or plain JSX with `code=jsx`); `TOKENS` is W3C design tokens JSON.'),
    /** Export one page (scene page id). Without page / node: the whole document (PDF / PPTX / draw.io / .fig: every page; images, SVG, HTML, code: the first page). */
    page: z.string().max(64).optional().describe('Export only this page. Without `page` or `node`, PDF, PPTX, draw.io and .fig contain every page; the other formats the first page.'),
    /** Export one layer (frame, section, shape…). */
    node: nodeId.optional().describe('Export only this layer (frame, section, shape, …).'),
    /** PNG / JPG / WEBP resolution multiplier (0.5–4, default 1). */
    scale: z.coerce.number().min(0.5).max(4).optional().describe('Resolution multiplier for PNG, JPG and WEBP (0.5–4, default 1).'),
    /** JPG / WEBP quality (1–100, default 90). */
    quality: z.coerce.number().int().min(1).max(100).optional().describe('JPG and WEBP quality (1–100, default 90).'),
    /** CODE flavour: tailwind (default) or plain jsx. */
    code: z.enum(['tailwind', 'jsx']).optional().describe('Flavour of `CODE` exports: `tailwind` (default) or plain `jsx`.'),
});
export type ExportDto = z.infer<typeof ExportSchema>;

// --- Settings --------------------------------------------------------------------------------------------------

export const UpdateBoardSettingsSchema = z.object({
    allow_organization_wide_boards: z.boolean().optional().describe('Whether boards can be made public to the whole organization.'),
    default_general_access: z.nativeEnum(BoardGeneralAccess).optional().describe('General access of new boards. `ORGANIZATION` only applies while organization-wide boards are allowed.'),
    default_general_access_role: z.enum([BoardRole.VIEWER, BoardRole.COMMENTER, BoardRole.EDITOR]).optional().describe('General access role of new boards.'),
    checkpoint_retention_days: z.number().int().min(7).max(3650).optional().describe('Days automatic checkpoints are kept (7–3650). Named versions are kept regardless.'),
    max_editors_per_board: z.number().int().min(1).max(500).optional().describe('Maximum number of editors per board (1–500, default 50): people editing a board live at once (more join read-only), and people a board\'s Editor shares reach (sharing beyond it answers `409` `board_editor_limit`).'),
});
export type UpdateBoardSettingsDto = z.infer<typeof UpdateBoardSettingsSchema>;

// --- Realtime room ---------------------------------------------------------------------------------------------

export const RoomJoinSchema = z.object({
    connection_id: z.string().min(1).max(100).describe('Your realtime connection ID, from the `realtime.ready` event of `GET /realtime/stream`.'),
    peer_id: z.string().min(1).max(100).optional().describe('ID of this browser tab. Tabs of one browser share a connection. Defaults to `connection_id`.'),
    /** Presence shown to others (name, color); the membership comes from the credential. */
    name: z.string().max(120).optional().describe('Name shown to other people in the room.'),
    color: z.string().max(20).optional().describe('Cursor and presence colour shown to others.'),
});
export type RoomJoinDto = z.infer<typeof RoomJoinSchema>;

export const RoomMessagesSchema = z.object({
    connection_id: z.string().min(1).max(100).describe('Your realtime connection ID, as used to join.'),
    /** This tab (tabs of one browser share the SSE connection): echoes carry it so the sender skips its own. */
    peer_id: z.string().min(1).max(100).optional().describe('ID of the sending tab. Broadcasts carry it so the sender can skip its own messages.'),
    messages: z.array(z.object({
        ns: z.string().max(40).describe('Namespace: `sync-step1`, `yjs-update` or `awareness`. Others are ignored.'),
        data: z.string().max(8 * 1024 * 1024).describe('Base64-encoded payload.'),
        to: z.string().max(100).optional().describe('Peer ID to send an `awareness` message to. Omit for everyone in the room.'),
    })).min(1).max(100).describe('Messages to send (1–100), processed in order.'),
});
export type RoomMessagesDto = z.infer<typeof RoomMessagesSchema>;

export const RoomLeaveSchema = z.object({
    connection_id: z.string().min(1).max(100).describe('Your realtime connection ID.'),
    peer_id: z.string().min(1).max(100).optional().describe('Tab that leaves. Omit to remove the whole connection from the room.'),
});
export type RoomLeaveDto = z.infer<typeof RoomLeaveSchema>;

export const FindNodesSchema = z.object({
    name: z.string().max(200).optional().describe('Match nodes by layer name (passed to the engine `find_nodes` tool).'),
    type: z.string().max(40).optional().describe('Match nodes by type, e.g. `FRAME`, `TEXT`, `STICKY`, `RECTANGLE`.'),
    text: z.string().max(200).optional().describe('Case-insensitive match on node text or name. Takes precedence over `name` and `type`.'),
    selector: z.string().max(500).optional().describe('CSS-like selector run by the engine `query_nodes` tool. Takes precedence over every other filter.'),
    limit: z.coerce.number().int().min(1).max(500).optional().describe('Maximum number of nodes to return (1–500). The `text` search returns 50 by default.'),
});

export const DirectoryQuerySchema = z.object({ q: z.string().max(100).optional().describe('Search term matched against member names and emails and team, branch and project names. Omit to list the organization.') });

export const KindQuerySchema = z.object({ kind: z.nativeEnum(BoardKind).optional().describe('Only templates of this board kind.') });

// --- Small queries ---------------------------------------------------------------------------------------------

export const BoardSpaceListQuerySchema = z.object({ archived: z.enum(['true', 'false']).optional().describe('`true` lists archived spaces instead of active ones. Default `false`.') });
export type BoardSpaceListQuery = z.infer<typeof BoardSpaceListQuerySchema>;
export const BoardFolderListQuerySchema = z.object({ space_id: z.string().uuid().optional().describe('Space whose folders to list. Omit to list your personal folders.') });
export type BoardFolderListQuery = z.infer<typeof BoardFolderListQuerySchema>;
export const PreviewVersionQuerySchema = z.object({ page: z.string().max(64).optional().describe('Page ID to render. Defaults to the first page of the version.') });
export type PreviewVersionQuery = z.infer<typeof PreviewVersionQuerySchema>;
