import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { BoardKind, RecordEntityType } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { BOARD_PERMS } from './services/boards-access.service';
import { BoardsService } from './services/boards.service';
import { BoardSharesService } from './services/board-shares.service';
import { BoardContentService } from './services/board-content.service';
import { BoardCommentsService } from './services/board-comments.service';
import { BoardVersionsService } from './services/board-versions.service';
import { BoardSpacesService } from './services/board-spaces.service';
import { BoardTransferService } from './services/board-transfer.service';
import { BoardLinksService } from './services/board-links.service';
import { BoardSettingsService } from './services/board-settings.service';
import { BoardDocumentService } from './services/board-document.service';
import { BoardsAccessService } from './services/boards-access.service';
import {
    BatchDto, BatchSchema, BoardListQuery, BoardListQuerySchema, CodeQuery, CodeQuerySchema, CommentQuery, CommentQuerySchema, ConnectorDto, ConnectorSchema,
    CreateAccessRequestDto, CreateAccessRequestSchema, CreateBoardDto, CreateBoardSchema, CreateCommentDto, CreateCommentSchema, CreateFolderDto, CreateFolderSchema,
    CreateLinkDto, CreateLinkSchema, CreateNodeDto, CreateNodeSchema, CreatePageSchema, CreateShareDto, CreateShareSchema, CreateSpaceDto, CreateSpaceSchema,
    CreateVersionDto, CreateVersionSchema, DecideAccessRequestSchema, DiagramDto, DiagramSchema, DocumentQuery, DocumentQuerySchema, DuplicateBoardDto,
    DuplicateBoardSchema, ExportDto, ExportSchema, FavoriteSchema, GeneralAccessDto, GeneralAccessSchema, ImportDto, ImportSchema, LinkQuerySchema, ReactionSchema,
    RenderDto, RenderSchema, ResolveCommentSchema, RoomJoinDto, RoomJoinSchema, RoomLeaveDto, RoomLeaveSchema, RoomMessagesDto, RoomMessagesSchema, SpaceMemberDto,
    SpaceMemberSchema, StickiesBulkDto, StickiesBulkSchema, ToolCall, ToolCallSchema, TransferBoardDto, TransferBoardSchema, UpdateBoardDto, UpdateBoardSchema,
    UpdateBoardSettingsDto, UpdateBoardSettingsSchema, UpdateCommentSchema, UpdateFolderDto, UpdateFolderSchema, UpdateNodeDto, UpdateNodeSchema, UpdateShareDto,
    UpdateShareSchema, UpdateSpaceDto, UpdateSpaceSchema,
} from './dto/boards.dto';

const P = BOARD_PERMS;
const v = <T extends z.ZodTypeAny>(s: T) => new ZodValidationPipe(s);
const FindNodesSchema = z.object({
    name: z.string().max(200).optional().describe('Match nodes by layer name (passed to the engine `find_nodes` tool).'),
    type: z.string().max(40).optional().describe('Match nodes by type, e.g. `FRAME`, `TEXT`, `STICKY`, `RECTANGLE`.'),
    text: z.string().max(200).optional().describe('Case-insensitive match on node text or name. Takes precedence over `name` and `type`.'),
    selector: z.string().max(500).optional().describe('CSS-like selector run by the engine `query_nodes` tool. Takes precedence over every other filter.'),
    limit: z.coerce.number().int().min(1).max(500).optional().describe('Maximum number of nodes to return (1–500). The `text` search returns 50 by default.'),
});
const DirectoryQuerySchema = z.object({ q: z.string().max(100).optional().describe('Search term matched against member names and emails and team, branch and project names. Omit to list the organization.') });
const KindQuerySchema = z.object({ kind: z.nativeEnum(BoardKind).optional().describe('Only templates of this board kind.') });

const BOARD_ID = 'ID of the board (UUID).';

/** 21 §20 — boards, sharing, content (headless engine), comments, versions, import / export, record links, realtime room. */
@ApiTags('Boards')
@ApiBearerAuth()
@Controller('boards')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardsController {
    constructor(
        private readonly boards: BoardsService,
        private readonly shares: BoardSharesService,
        private readonly content: BoardContentService,
        private readonly comments: BoardCommentsService,
        private readonly versions: BoardVersionsService,
        private readonly transfer: BoardTransferService,
        private readonly links: BoardLinksService,
        private readonly docs: BoardDocumentService,
        private readonly access: BoardsAccessService,
    ) { }

    // --- Collection ------------------------------------------------------------------------------------------------

    @Get()
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List boards',
        description: [
            'Returns the boards you can open, one page at a time, as `{ data, total, page, limit }`. Each row carries the owner, your role (`my_role`), `visibility` (`private`, `shared` or `organization`), the share count, whether it is one of your favorites, its space, a small inline `preview_svg` when the preview is under 60 KB (`has_preview` says whether one exists) and edit and view timestamps.',
            '',
            '**Tabs.** `tab` picks the list: `all` (default, everything you can open), `mine` (boards you own), `shared` (owned by others and reaching you; narrow it with `access=direct` for shares, spaces and projects, or `access=organization` for boards public to the organization), `favorites`, `recent` (viewed in the last 90 days, last viewed first), `trash` (your trashed boards) and `templates`. Template boards only appear in `templates`, or when you filter by `space_id`.',
            '',
            '**Filters.** `space_id`, `folder_id` (`root` for boards outside any folder), `project_id`, `kind` and `owner_membership_id`. `q` matches the title and description; add `deep=true` to also search the text inside boards.',
            '',
            '**Sorting.** `sort` is `updated` (default, last edited first), `created`, `title` or `viewed` (your last view first; only boards you have viewed are returned).',
            '',
            'Holders of `boards.boards.manage_all` see every board of the organization, and every trashed board in the `trash` tab.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(v(BoardListQuerySchema)) q: BoardListQuery) {
        return this.boards.list(ctx, q);
    }

    @Post()
    @RequirePermission(P.create)
    @ApiOperation({
        summary: 'Create a board',
        description: [
            'Creates a board owned by you. Start blank, from a built-in template (pass its `key` from the template gallery as `template`) or from an organization template board (pass its ID). `kind` defaults to the kind of the template, or `WHITEBOARD` for a blank board; whiteboards start in hand-drawn style.',
            '',
            'Optionally place the board in a space and folder (`space_id`, `folder_id`) and link it to a project: members of `project_id` then get `project_default_role` (default `EDITOR`) on it. General access follows the organization Boards settings. Returns the board detail, like the get endpoint.',
            '',
            'Boards are owned by members, so a service account or an organization API key gets `400` `board_owner_required`. Other errors: `404` `board_template_not_found`, `400` `board_not_template`, `403` `board_space_forbidden` when you are not an editor of the space, `400` `board_folder_space_mismatch`. Records a `board.created` audit event and emits the `boards.board.created` event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(v(CreateBoardSchema)) dto: CreateBoardDto) {
        return this.boards.create(ctx, dto);
    }

    @Get('templates')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List board templates',
        description: 'Returns the template gallery in two lists: `builtin`, the templates that ship with the product (each with a `key` to pass as `template` when creating a board), and `organization`, the template boards of your organization that you can open (up to 100, sorted by title, with an inline preview when it is under 60 KB). Filter both by `kind`.',
    })
    templates(@CurrentOrg() ctx: OrgContext, @Query(v(KindQuerySchema)) q: { kind?: BoardKind }) {
        return this.boards.templates(ctx, q.kind);
    }

    @Get('tools')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List board engine tools',
        description: 'Returns the catalog of board engine tools you can call with the run-tool and batch endpoints. Each entry has `name`, `description`, `input_schema` (the JSON Schema of its `args`) and `mutates` (whether the tool changes the document). Tools that need the network, a browser viewport or a selection are left out.',
    })
    tools() {
        return this.content.tools();
    }

    @Get('directory')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Search people and groups to share with',
        description: 'Returns members (active and invited, with their membership `type`), teams, branches and projects of the organization to pick share recipients from. Without `q` it returns up to 200 members and 50 of each group; with `q` it matches member names and emails and group names, and returns up to 20 members and 10 of each group.',
    })
    directory(@CurrentOrg() ctx: OrgContext, @Query(v(DirectoryQuerySchema)) q: { q?: string }) {
        return this.shares.directory(ctx, q.q);
    }

    @Get('linked')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List boards linked to a record',
        description: 'Returns the boards linked to one record of another module (for example a project, task or deal), newest link first, up to 100. Only boards you can open are included. Each item has the link `id`, the optional `node_id` and `label`, and a short `board` summary (`id`, `title`, `kind`, `last_edited_at`).',
    })
    linked(@CurrentOrg() ctx: OrgContext, @Query(v(LinkQuerySchema)) q: { entity_type: RecordEntityType; entity_id: string }) {
        return this.links.forRecord(ctx, q.entity_type, q.entity_id);
    }

    @Post('imports')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Import a board from a file or text',
        description: [
            'Imports content from a Document (`document_id`) or from inline `text` and returns `{ job_id, board_id, format, report }`. Formats: `FIG`, `SKETCH`, `PEN`, `DRAWIO`, `EXCALIDRAW`, `SVG`, `MERMAID` and `CSV` (one sticky note per row, up to 500; a `text` or `title` column holds the text and an optional `color` column the colour). Binary formats (`FIG`, `SKETCH`) need `document_id`.',
            '',
            'Without `board_id` a new board is created, which needs `boards.boards.create`. Its kind defaults by format: `DESIGN` for .fig, SVG, Sketch and .pen, `DIAGRAM` for Mermaid and draw.io, `WHITEBOARD` otherwise. With `board_id`, `SVG`, `MERMAID`, `CSV` and `EXCALIDRAW` content is added to that board, which needs the Editor role; other formats answer `400` `board_import_new_only`.',
            '',
            'Every import is tracked as a transfer job and recorded as a `board.imported` audit event. Errors: `400` `board_import_source` (no source, or a binary format sent as text), `400` `board_import_too_large` (over 50 MB), `400` `board_import_empty` (a CSV without rows), `400` `board_import_failed`.',
        ].join('\n'),
    })
    importFrom(@CurrentOrg() ctx: OrgContext, @Body(v(ImportSchema)) dto: ImportDto) {
        return this.transfer.import(ctx, dto);
    }

    @Post('imports/upload')
    @RequirePermission(P.read)
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
    @ApiOperation({
        summary: 'Import a board from an uploaded file',
        description: [
            'Works like the import endpoint, but the file is sent as the multipart field `file` (up to 50 MB). The format follows the file extension (`.fig`, `.sketch`, `.pen`, `.drawio`, `.dio`, `.xml`, `.excalidraw`, `.svg`, `.csv`, `.mmd`, `.mermaid`) unless you send `format`, and the title defaults to the file name without its extension. Other import options (`board_id`, `kind`, `space_id`, `folder_id`) go in the same form.',
            '',
            'Errors: `400` `file_required`, `400` `board_import_format` for an unsupported extension, and the errors of the import endpoint.',
        ].join('\n'),
    })
    @ApiBody({
        description: 'The file to import and optional import options.',
        schema: {
            type: 'object',
            required: ['file'],
            properties: {
                file: { type: 'string', format: 'binary', description: 'The file to import, at most 50 MB.' },
                format: { type: 'string', enum: ['FIG', 'SVG', 'MERMAID', 'CSV', 'DRAWIO', 'SKETCH', 'PEN', 'EXCALIDRAW'], description: 'Import format. Defaults to the format of the file extension.' },
                title: { type: 'string', description: 'Title of the new board. Defaults to the file name without its extension.' },
                kind: { type: 'string', enum: ['WHITEBOARD', 'DIAGRAM', 'DESIGN'], description: 'Kind of the new board. Defaults by format.' },
                board_id: { type: 'string', format: 'uuid', description: 'Add the content to this existing board instead of creating one (SVG, MERMAID, CSV and EXCALIDRAW only).' },
                space_id: { type: 'string', format: 'uuid', description: 'Space of the new board.' },
                folder_id: { type: 'string', format: 'uuid', description: 'Folder of the new board.' },
            },
        },
    })
    importUpload(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: IncomingFile, @Body(v(ImportSchema.partial())) dto: Partial<ImportDto>) {
        return this.transfer.importUpload(ctx, file, dto);
    }

    @Get('transfers')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List my import and export jobs',
        description: 'Returns your 50 most recent import and export jobs (a service account sees the jobs it started), newest first, each with `direction`, `format`, `status` (`QUEUED`, `RUNNING`, `COMPLETED` or `FAILED`), the board, the source or result Document, a `report` and any `error`.',
    })
    jobs(@CurrentOrg() ctx: OrgContext) {
        return this.transfer.jobs(ctx);
    }

    // --- One board -------------------------------------------------------------------------------------------------

    @Get(':id')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Get a board',
        description: [
            'Returns a board with its details and what you can do on it: `my_role` (`OWNER`, `EDITOR`, `COMMENTER` or `VIEWER`) and `capabilities` (`can_view`, `can_edit`, `can_comment`, `can_share`, `can_export`, `can_duplicate`, `can_delete`, `can_manage`, `break_glass`), plus its pages, sharing summary, owner settings, document size and, when you can share, the number of pending access requests.',
            '',
            'A board of your organization that you cannot open answers `403` `board_access_required` with `board`, `access_request_pending` and `can_request`, so you can offer to request access. Unknown boards answer `404` `board_not_found`. Trashed boards are only returned to their owner and to holders of `boards.boards.manage_all`.',
            '',
            'Holders of `boards.boards.manage_all` can open any board. `break_glass` is `true` when that permission is their only way in, and reading the content of such a board is audited.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.get(ctx, id);
    }

    @ApiOperation({
        summary: 'Update a board',
        description: [
            'Updates the details, placement and settings of a board. Send only the fields to change; returns the updated board detail.',
            '',
            '- `title`, `description`, `kind`, `hand_drawn`, `space_id`, `folder_id`, `project_id` and `project_default_role` need the Editor role (`403` `board_read_only`). Moving the board to another space without `folder_id` takes it out of its folder.',
            '- `editors_can_share`, `viewers_can_export` and `viewers_can_duplicate` can only be changed by the owner (`403` `board_owner_only`).',
            '- `is_template` and `template_category` need `boards.templates.manage`.',
            '',
            'Records a `board.updated` audit event, emits `boards.board.updated` and tells people with the board open to refresh.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Patch(':id')
    @RequirePermission(P.update)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(UpdateBoardSchema)) dto: UpdateBoardDto) {
        return this.boards.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission(P.delete)
    @ApiOperation({
        summary: 'Move a board to the trash',
        description: 'Moves a board to the Boards trash. Only the owner or a holder of `boards.boards.manage_all` can do it (`403` `board_role_required`). The board can be restored until `purge_at` in the response; after that it is deleted permanently. People with the board open are told it was deleted, and an audit event is recorded.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    trash(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.trash(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore a board from the trash',
        description: 'Brings a trashed board back where it was and returns the board detail. Only the owner or a holder of `boards.boards.manage_all` can restore it. Restoring a board that is not in the trash just returns it. Records a `board.restored_from_trash` audit event and emits `boards.board.restored_from_trash`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/restore')
    @RequirePermission(P.delete)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.restore(ctx, id);
    }

    @Delete(':id/purge')
    @RequireAnyPermission(P.delete, 'boards.trash.manage')
    @ApiOperation({
        summary: 'Delete a board permanently',
        description: [
            'Permanently deletes a trashed board and its content. This cannot be undone.',
            '',
            'Holders of `boards.trash.manage` can purge any trashed board through the shared trash. Otherwise only the owner (with `boards.boards.delete`) or a holder of `boards.boards.manage_all` can, and the board must already be in the trash (`400` `board_not_in_trash`). Nothing can be purged while a legal hold is on (`409` `legal_hold`). Records a `board.purged` audit event and emits `boards.board.deleted`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    purge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.purge(ctx, id);
    }

    @ApiOperation({
        summary: 'Duplicate a board',
        description: 'Creates a copy of a board, with all its content, owned by you, and returns the new board detail. The title defaults to `<title> (copy)`. The copy keeps the description, kind, project link and space (unless you pass `space_id`), and goes into `folder_id` or the top level. Needs the Editor role, or any role when the owner allows viewers to duplicate (`viewers_can_duplicate`); otherwise `403` `board_role_required`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/duplicate')
    @RequirePermission(P.create)
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(DuplicateBoardSchema)) dto: DuplicateBoardDto) {
        return this.boards.duplicate(ctx, id, dto);
    }

    @Post(':id/transfer')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Transfer board ownership',
        description: 'Makes another active member of the organization the owner of the board and returns the board detail. Only the current owner or a holder of `boards.boards.manage_all` can transfer (`403` `board_owner_only`). The previous owner keeps editing through an Editor share, and any member share of the new owner is removed. The new owner is notified. Records a `board.ownership_transferred` audit event. `404` `member_not_found` when `membership_id` is not an active member.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    transferOwner(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(TransferBoardSchema)) dto: TransferBoardDto) {
        return this.boards.transfer(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Set the general access of a board',
        description: [
            'Sets who in the organization can open the board without a share: `RESTRICTED` (only the owner, shares, space members and project members) or `ORGANIZATION` (every full member, or only the members of `general_access_branch_id`), with the role in `general_access_role`. Guests and external collaborators are never reached by general access; share the board with them directly.',
            '',
            "Only the owner or a holder of `boards.boards.manage_all` can change it (`403` `board_owner_only`). `ORGANIZATION` answers `403` `board_org_wide_disabled` when the organization's Boards settings do not allow organization-wide boards. Records a `board.general_access_changed` audit event and emits `boards.board.general_access_changed`.",
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Put(':id/general-access')
    @RequirePermission(P.share)
    generalAccess(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(GeneralAccessSchema)) dto: GeneralAccessDto) {
        return this.boards.setGeneralAccess(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Favorite or unfavorite a board',
        description: 'Adds the board to your favorites (`favorite: true`) or removes it (`false`) and returns `{ id, is_favorite }`. Favorites are personal and listed with `tab=favorites`. Idempotent. Callers that are not members, such as service accounts, get `400` `member_required`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Put(':id/favorite')
    @RequirePermission(P.read)
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(FavoriteSchema)) dto: { favorite: boolean }) {
        return this.boards.setFavorite(ctx, id, dto.favorite);
    }

    @ApiOperation({
        summary: 'Get a board preview image',
        description: "Returns the stored preview of the board's first page as an SVG image (`image/svg+xml`), refreshed a few seconds after edits. Use it when a list row has `has_preview: true` but no inline `preview_svg`. Returns an empty SVG when no preview exists yet.",
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/preview.svg')
    @RequirePermission(P.read)
    @Header('Content-Type', 'image/svg+xml')
    @Header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:")
    @Header('Cache-Control', 'private, max-age=30')
    async preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return (await this.boards.preview(ctx, id)) ?? '<svg xmlns="http://www.w3.org/2000/svg"/>';
    }

    // --- Sharing ---------------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List the shares of a board',
        description: 'Returns the owner, the general access settings, `editors_can_share`, whether you can share (`can_share`) and every share: principal type and ID, display `name`, `role`, `expires_at`, and a member summary for member shares.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/shares')
    @RequirePermission(P.read)
    listShares(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.shares.list(ctx, id);
    }

    @ApiOperation({
        summary: 'Share a board',
        description: [
            'Gives a member, team, branch, project (its members) or service account a role on the board: `VIEWER` (default), `COMMENTER` or `EDITOR`, optionally until `expires_at`. Sharing again with the same principal updates the role and expiry of the existing share.',
            '',
            'You can share as the owner, or as an editor when the owner turned on `editors_can_share`; otherwise `403` `board_share_forbidden`. Ownership cannot be shared (`400` `board_share_owner`; transfer ownership instead), and sharing with the owner answers `409` `board_share_owner`. Members must be active or invited (`400` `member_inactive`); unknown principals answer `404` `principal_not_found`. A new `EDITOR` grant must keep the owner plus everyone the Editor shares reach (each member of a shared team, branch or project counts once) within `max_editors_per_board` of the Boards settings (`409` `board_editor_limit` with `max_editors` and `editors`).',
            '',
            'The people reached are notified (with your optional `message`) and their pending access requests are approved. Records a `board.share_added` audit event and emits `boards.board.shared`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/shares')
    @RequirePermission(P.share)
    addShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateShareSchema)) dto: CreateShareDto) {
        return this.shares.create(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update a share',
        description: 'Changes the role or the expiry of a share; send `expires_at: null` to remove the expiry. The same sharing rules apply as when sharing (`403` `board_share_forbidden`, `400` `board_share_owner`, `409` `board_editor_limit` when raising a share to `EDITOR` would pass the editor limit). `404` `board_share_not_found` for an unknown share. Records a `board.share_changed` audit event; people with the board open re-check their access.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'shareId', description: 'ID of the share (UUID).' })
    @Patch(':id/shares/:shareId')
    @RequirePermission(P.share)
    updateShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('shareId', ParseUUIDPipe) shareId: string, @Body(v(UpdateShareSchema)) dto: UpdateShareDto) {
        return this.shares.update(ctx, id, shareId, dto);
    }

    @Delete(':id/shares/:shareId')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Remove a share',
        description: 'Revokes a share. People who can share the board may remove any share; anyone may remove their own member share to leave the board. Open sessions of people who lost access are closed. Records a `board.share_revoked` audit event and emits `boards.board.share_revoked`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'shareId', description: 'ID of the share (UUID).' })
    removeShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('shareId', ParseUUIDPipe) shareId: string) {
        return this.shares.remove(ctx, id, shareId);
    }

    @ApiOperation({
        summary: 'Request access to a board',
        description: [
            'Asks for access to a board of your organization that you cannot open, with an optional `message` and the `role` you want (default `VIEWER`). The owner, and editors when `editors_can_share` is on, are notified. If you already have a pending request it is returned instead of creating a second one. Requests expire after 30 days.',
            '',
            'Errors: `409` `board_access_exists` when you already have access, `400` `member_required` for callers that are not members. Emits `boards.board.access_requested`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/access-requests')
    @RequirePermission(P.read)
    requestAccess(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateAccessRequestSchema)) dto: CreateAccessRequestDto) {
        return this.shares.request(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List the access requests of a board',
        description: 'Returns the pending access requests with their requester, newest first. Requests older than 30 days are marked expired first. Returns an empty list when you cannot share the board.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/access-requests')
    @RequirePermission(P.read)
    listRequests(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.shares.listRequests(ctx, id);
    }

    @ApiOperation({
        summary: 'Approve an access request',
        description: 'Approves a pending request and shares the board with the requester with the role they asked for, or the `role` you pass. Returns `{ id, status, granted_role }`. The requester is notified and a `board.access_request_approved` audit event is recorded. `404` `board_access_request_not_found` when the request does not exist or was already decided; `409` `board_editor_limit` when granting `EDITOR` would pass the editor limit of the Boards settings.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'requestId', description: 'ID of the access request (UUID).' })
    @Post(':id/access-requests/:requestId/approve')
    @RequirePermission(P.share)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('requestId', ParseUUIDPipe) requestId: string, @Body(v(DecideAccessRequestSchema)) dto: { role?: 'EDITOR' | 'COMMENTER' | 'VIEWER' }) {
        return this.shares.decide(ctx, id, requestId, true, dto.role);
    }

    @ApiOperation({
        summary: 'Decline an access request',
        description: 'Declines a pending request without giving access. The requester is notified and a `board.access_request_declined` audit event is recorded. `404` `board_access_request_not_found` when the request does not exist or was already decided.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'requestId', description: 'ID of the access request (UUID).' })
    @Post(':id/access-requests/:requestId/decline')
    @RequirePermission(P.share)
    decline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('requestId', ParseUUIDPipe) requestId: string) {
        return this.shares.decide(ctx, id, requestId, false);
    }

    // --- Content ---------------------------------------------------------------------------------------------------

    @Get(':id/document')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Get the scene graph of a board',
        description: 'Returns the scene graph of the board as JSON: pages and nodes with their geometry, styles and text. Narrow it to one page (`page`) or to the subtree of one node (`node`), and limit the nesting with `depth` (0–12, default 3). For a compact text view, use the outline endpoint.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    document(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(DocumentQuerySchema)) q: DocumentQuery) {
        return this.content.document(ctx, id, q);
    }

    @Get(':id/outline')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Get a text outline of a board',
        description: 'Returns a compact text `outline` of the whole board (pages, frames, sticky notes and text) with its `pages` and `node_count`. Built for AI agents, search and summaries; much smaller than the scene graph.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    outline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.content.outline(ctx, id);
    }

    @ApiOperation({
        summary: 'List board pages',
        description: 'Returns the pages of the board in order, each with `page_key` (the page ID that other endpoints take as `page`), `name` and `sort_order`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/pages')
    @RequirePermission(P.read)
    pages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.content.pages(ctx, id);
    }

    @ApiOperation({
        summary: 'Add a page to a board',
        description: 'Adds a page with the given `name` and returns it. Needs the Editor role (`403` `board_read_only`). Like every content edit, the change is live for everyone with the board open.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/pages')
    @RequirePermission(P.update)
    createPage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreatePageSchema)) dto: { name: string }) {
        return this.content.createPage(ctx, id, dto.name);
    }

    @Get(':id/nodes')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Find nodes on a board',
        description: [
            'Searches the nodes of the board in one of three ways, in this order of precedence:',
            '',
            '- `selector`: a CSS-like selector run by the engine `query_nodes` tool.',
            '- `text`: a case-insensitive match on node text or name (50 results by default).',
            '- `name` and `type`: the engine `find_nodes` tool.',
            '',
            '`limit` caps the number of results (1–500).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    findNodes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(FindNodesSchema)) q: z.infer<typeof FindNodesSchema>) {
        return this.content.findNodes(ctx, id, q);
    }

    @ApiOperation({
        summary: 'Create a node',
        description: [
            'Creates a shape, text or sticky note at `x`, `y` (default 0, 0) on `page` (default the first page) or inside `parent_id`, and returns it with its `id`. Shapes default to 200 × 120; text sizes to its content. `text` applies to `TEXT` and `STICKY` nodes. `color` is a hex fill for shapes, or a palette name for sticky notes (`yellow`, `blue`, `green`, `pink`, `orange`, `purple`, `gray`).',
            '',
            'Needs the Editor role (`403` `board_read_only`). The edit is stored and shows up immediately for everyone with the board open.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/nodes')
    @RequirePermission(P.update)
    createNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateNodeSchema)) dto: CreateNodeDto) {
        return this.content.createNode(ctx, id, dto);
    }

    @Post(':id/nodes/batch')
    @RequirePermission(P.update)
    @ApiOperation({
        summary: 'Run several tools as one edit',
        description: 'Runs up to 200 engine tool calls (`{ tool, args }`) in order as one atomic edit and returns their `results`. If any call fails nothing is applied and the request answers `400` `board_edit_failed`; unknown tools answer `404` `board_tool_unknown`. Needs the Editor role, even when every call is read-only. The tool catalog endpoint lists the tools and their argument schemas.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    batch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(BatchSchema)) dto: BatchDto) {
        return this.content.batch(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Update a node',
        description: 'Changes the position, size, name, rotation, opacity, visibility or lock state of a node. `text` replaces the text of a text node, or the body text of a sticky note or a shape with text. `color` sets a hex fill, or a palette colour for sticky notes. Returns the node with its direct children. Needs the Editor role; `400` `board_edit_failed` when the node does not exist or has no text to replace.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'nodeId', description: 'ID of the node in the scene graph, e.g. `12:345`.' })
    @Patch(':id/nodes/:nodeId')
    @RequirePermission(P.update)
    updateNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId') nodeId: string, @Body(v(UpdateNodeSchema)) dto: UpdateNodeDto) {
        return this.content.updateNode(ctx, id, nodeId, dto);
    }

    @ApiOperation({
        summary: 'Delete a node',
        description: 'Deletes a node from the board and returns `{ id, deleted }`. Needs the Editor role. The change is live for everyone with the board open; restore an earlier version to undo it.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'nodeId', description: 'ID of the node in the scene graph, e.g. `12:345`.' })
    @Delete(':id/nodes/:nodeId')
    @RequirePermission(P.update)
    deleteNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId') nodeId: string) {
        return this.content.deleteNode(ctx, id, nodeId);
    }

    @Post(':id/stickies')
    @RequirePermission(P.update)
    @ApiOperation({
        summary: 'Add sticky notes in bulk',
        description: [
            'Adds up to 200 sticky notes at once on the first page (or inside `parent_id`), in a grid of `columns` (default 5), and returns the new node `ids` and `count`. Pass `items` (each with `text` and an optional `color`), or `lines`: text split on new lines or semicolons, keeping the first comma-separated value of each line. Without `x`, the grid starts to the right of the existing content.',
            '',
            'Errors: `400` `board_stickies_empty`, `400` `board_stickies_too_many`, `403` `board_read_only`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    stickies(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(StickiesBulkSchema)) dto: StickiesBulkDto) {
        return this.content.stickiesBulk(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Connect two nodes',
        description: 'Draws a connector from node `from_id` to node `to_id`, with an optional `label`, and returns the connector node. Needs the Editor role.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/connectors')
    @RequirePermission(P.update)
    connector(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ConnectorSchema)) dto: ConnectorDto) {
        return this.content.connector(ctx, id, dto);
    }

    @Post(':id/diagram')
    @RequirePermission(P.update)
    @ApiOperation({
        summary: 'Draw a diagram from Mermaid',
        description: 'Turns a Mermaid flowchart (`flowchart LR`, `graph TD`, …) into editable shapes and connectors laid out without overlaps, at `x`, `y` or inside `parent_id`, and returns the created nodes. Subgraphs are not supported: a diagram that cannot be laid out answers `400` `board_diagram_layout_failed`. Needs the Editor role.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    diagram(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(DiagramSchema)) dto: DiagramDto) {
        return this.content.diagram(ctx, id, dto);
    }

    @Post(':id/tools/run')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Run a board engine tool',
        description: 'Runs one tool from the tool catalog with its `args` and returns `{ result }`. Read-only tools work with any role on the board; tools that change the document need the Editor role and `boards.boards.update` (`403` `board_read_only`). Unknown or unavailable tools answer `404` `board_tool_unknown`; a failing tool answers `400` (`board_read_failed` or `board_edit_failed`).',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    runTool(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ToolCallSchema)) dto: ToolCall) {
        return this.content.runTool(ctx, id, dto);
    }

    @Post(':id/render')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Render a board as SVG',
        description: 'Renders one page (`page`) or one node (`node`) of the board as SVG and returns `{ format, svg }`. `400` `board_render_failed` when the target cannot be rendered.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    render(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RenderSchema)) dto: RenderDto) {
        return this.content.render(ctx, id, dto);
    }

    @Get(':id/code')
    @RequirePermission(P.export)
    @ApiOperation({
        summary: 'Generate code for a node',
        description: [
            'Generates front-end code for one node and returns `{ node, framework, code, jsx }`: `code` comes from the engine code export (or `{ error }` when it fails) and `jsx` is the JSX view of the node (`null` when unavailable). `framework` is `react` (default, with CSS), `tailwind` (React with Tailwind classes), `vue`, `svelte` or `html`. For `svelte`, `code.files` holds `<Name>.svelte` (the markup, and any behaviour scripts in `onMount`), the `<Name>.css` stylesheet it imports and the image assets, named after the node.',
            '',
            'Needs export rights: the Editor role, or any role when the owner allows viewers to export (`403` `board_export_forbidden`).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    code(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(CodeQuerySchema)) q: CodeQuery) {
        return this.content.code(ctx, id, q);
    }

    // --- Export ----------------------------------------------------------------------------------------------------

    @Post(':id/exports')
    @RequirePermission(P.export)
    @ApiOperation({
        summary: 'Export a board to a file',
        description: [
            'Exports the board, saves the file as a Document attached to the board and returns `{ job_id, document_id, download_path, filename, size_bytes, expires_at, warnings }`. `download_path` is a signed link that works until `expires_at`.',
            '',
            "**Formats.** `FIG`, `SVG`, `PNG`, `JPG`, `WEBP`, `PDF`, `PPTX`, `DRAWIO`, `HTML`, `CODE` (Tailwind JSX, or plain JSX with `code=jsx`) and `TOKENS` (W3C design tokens JSON from the board's variables and styles). Export one `page` or one `node`; without them, PDF, PPTX, draw.io and .fig contain every page and the other formats the first page. `scale` (0.5–4) applies to PNG, JPG and WebP, `quality` (1–100) to JPG and WebP.",
            '',
            'Needs export rights: the Editor role, or any role when the owner allows viewers to export (`403` `board_export_forbidden`). Errors: `400` `board_export_target` (for example nothing to export as tokens), `400` `board_export_failed`. Each export is tracked as a transfer job and recorded as a `board.exported` audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    exportDoc(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ExportSchema)) dto: ExportDto) {
        return this.transfer.export(ctx, id, dto);
    }

    @Get(':id/export')
    @RequirePermission(P.export)
    @ApiOperation({
        summary: 'Download a board export',
        description: 'Exports the board and streams the file in the response as an attachment, without keeping a Document. Takes the same options as the export endpoint, as query parameters, with the same rules and errors. Records a `board.exported` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    async exportFile(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(ExportSchema)) q: ExportDto, @Res() res: Response) {
        const file = await this.transfer.exportBytes(ctx, id, q);
        res.setHeader('Content-Type', file.mimetype);
        res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(file.buffer);
    }

    // --- Comments --------------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List comment threads',
        description: [
            'Returns up to 300 comment threads, newest first, each with its replies (oldest first), author, position (`page_key`, `node_id`, `x`, `y`), mentions, resolution and grouped `reactions` (`emoji`, `count`, `mine`). `is_agent` marks comments written by a service account.',
            '',
            '`filter` is `all` (default), `open`, `resolved`, `mine` (threads you started) or `mentions` (threads that mention you in the first comment or a reply). `page` limits the list to one page.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/comments')
    @RequirePermission(P.read)
    listComments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(CommentQuerySchema)) q: CommentQuery) {
        return this.comments.list(ctx, id, q);
    }

    @ApiOperation({
        summary: 'Add a comment',
        description: [
            "Starts a thread pinned to a page (`page_key`), a node (`node_id`) or a point (`x`, `y`), or replies to a thread with `parent_id`. Replies take the thread's position, and replying to a reply answers `400` `board_comment_nested`. Replying to a resolved thread reopens it.",
            '',
            '`mentions` takes membership IDs of your organization; mentioned people are notified, even without access to the board. The board owner is notified of new threads and earlier participants of replies. Needs the Commenter role (`403` `board_role_required`). Records a `board.comment_created` audit event and emits `boards.comment.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/comments')
    @RequirePermission(P.comment)
    addComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateCommentSchema)) dto: CreateCommentDto) {
        return this.comments.create(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Edit a comment',
        description: 'Replaces the body of one of your comments and sets `edited_at`. Only the author can edit a comment (`403` `board_comment_author_only`).',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'commentId', description: 'ID of the comment or reply (UUID).' })
    @Patch(':id/comments/:commentId')
    @RequirePermission(P.comment)
    editComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(UpdateCommentSchema)) dto: { body: string }) {
        return this.comments.update(ctx, id, commentId, dto.body);
    }

    @ApiOperation({
        summary: 'Delete a comment',
        description: 'Deletes a comment or reply. The author, the board owner and holders of `boards.boards.manage_all` can delete it (`403` `board_comment_author_only`). Records a `board.comment_deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'commentId', description: 'ID of the comment or reply (UUID).' })
    @Delete(':id/comments/:commentId')
    @RequirePermission(P.comment)
    deleteComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.comments.remove(ctx, id, commentId);
    }

    @ApiOperation({
        summary: 'Resolve or reopen a thread',
        description: 'Resolves a comment thread (`resolved: true`, the default) or reopens it (`false`). Only threads can be resolved, not replies (`400` `board_comment_nested`). Needs the Commenter role. Resolving emits `boards.comment.resolved`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'commentId', description: 'ID of the thread, i.e. its first comment (UUID).' })
    @Post(':id/comments/:commentId/resolve')
    @RequirePermission(P.comment)
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(ResolveCommentSchema)) dto: { resolved: boolean }) {
        return this.comments.resolve(ctx, id, commentId, dto.resolved);
    }

    @ApiOperation({
        summary: 'Toggle a reaction on a comment',
        description: 'Adds your `emoji` reaction to a comment, or removes it when you already reacted with that emoji, and returns `{ emoji, active }`. Needs the Commenter role; callers that are not members get `400` `member_required`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'commentId', description: 'ID of the comment or reply (UUID).' })
    @Post(':id/comments/:commentId/reactions')
    @RequirePermission(P.comment)
    react(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(ReactionSchema)) dto: { emoji: string }) {
        return this.comments.react(ctx, id, commentId, dto.emoji);
    }

    // --- Versions --------------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List board versions',
        description: "Returns up to 200 versions, newest first. `kind` is `AUTO` (checkpoints taken while people edit), `NAMED` (saved by someone) or `RESTORE` (the state saved before a restore). Automatic checkpoints expire after the organization's checkpoint retention period (`expires_at`); expired ones are left out.",
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/versions')
    @RequirePermission(P.read)
    listVersions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.versions.list(ctx, id);
    }

    @ApiOperation({
        summary: 'Save a named version',
        description: 'Saves the current state of the board as a named version, with an optional `description`. Named versions do not expire. Needs the Editor role. Records a `board.version_created` audit event and emits `boards.board.version_created`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/versions')
    @RequirePermission(P.update)
    createVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateVersionSchema)) dto: CreateVersionDto) {
        return this.versions.create(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Preview a version',
        description: 'Returns a read-only view of a version: its `pages`, its text `outline` and an `svg` render of `page` (default its first page; `null` when it cannot be rendered). `404` `board_version_not_found` for an unknown version.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'versionId', description: 'ID of the version (UUID).' })
    @Get(':id/versions/:versionId')
    @RequirePermission(P.read)
    previewVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string, @Query(v(z.object({ page: z.string().max(64).optional().describe('Page ID to render. Defaults to the first page of the version.') }))) q: { page?: string }) {
        return this.versions.preview(ctx, id, versionId, q.page);
    }

    @ApiOperation({
        summary: 'Restore a version',
        description: 'Makes a version the current content of the board for everyone. The current state is saved first as a `RESTORE` version, so a restore can itself be undone. Returns `{ restored }` with the version ID. Needs the Editor role. Records a `board.version_restored` audit event and emits `boards.board.version_restored`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'versionId', description: 'ID of the version to restore (UUID).' })
    @Post(':id/versions/:versionId/restore')
    @RequirePermission(P.update)
    restoreVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
        return this.versions.restore(ctx, id, versionId);
    }

    // --- Record links ----------------------------------------------------------------------------------------------

    @ApiOperation({
        summary: 'List records linked to a board',
        description: 'Returns the links between this board (or a node on it) and records of other modules, newest first, each with `entity_type`, `entity_id`, the optional `node_id` and `label`.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Get(':id/links')
    @RequirePermission(P.read)
    listLinks(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.links.list(ctx, id);
    }

    @ApiOperation({
        summary: 'Link a record to a board',
        description: 'Links a record of another module (`entity_type`, `entity_id`) to the board, or to one node on it with `node_id`, with an optional `label`, and returns the link. The record then lists the board for people who can open it. Needs the Editor role. Records a `board.record_linked` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @Post(':id/links')
    @RequirePermission(P.update)
    addLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateLinkSchema)) dto: CreateLinkDto) {
        return this.links.create(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Remove a record link',
        description: 'Deletes a link between the board and a record. Needs the Editor role; `404` `board_link_not_found` for an unknown link. Records a `board.record_unlinked` audit event.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    @ApiParam({ name: 'linkId', description: 'ID of the record link (UUID).' })
    @Delete(':id/links/:linkId')
    @RequirePermission(P.update)
    removeLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('linkId', ParseUUIDPipe) linkId: string) {
        return this.links.remove(ctx, id, linkId);
    }

    // --- Realtime room (21 §9) -------------------------------------------------------------------------------------

    @Post(':id/room/join')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Join the live collaboration room',
        description: [
            'Joins the live room of the board for real-time co-editing. Open the realtime event stream first (`GET /realtime/stream`) and pass the `connection_id` from its `realtime.ready` event. `peer_id` identifies this browser tab (default the connection ID); `name` and `color` are shown to others.',
            '',
            "Returns your `role`, `can_edit` and `can_comment`, `editor_limit_reached` and `max_editors`, the document `epoch`, the server's Yjs `state_vector` (base64) to sync against, and the other `peers`. Room traffic then arrives on the stream as `boards.room.message` and `boards.room.peer` events. Joining also marks the board as recently viewed by you. `400` `realtime_connection_invalid` when the connection is not yours.",
            '',
            'At most `max_editors_per_board` people (Boards settings, default 50) edit a board live at once; one person counts once across tabs. An editor who joins when that many others are editing gets `can_edit: false` and `editor_limit_reached: true`, and joins again to edit once someone leaves.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    async join(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RoomJoinSchema)) dto: RoomJoinDto) {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.join(ctx, board, caps, dto.connection_id, { peer_id: dto.peer_id ?? dto.connection_id, name: dto.name ?? null, color: dto.color ?? null });
    }

    @Post(':id/room/messages')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Send live collaboration messages',
        description: [
            'Sends up to 100 room messages from a joined connection and returns `{ replies }`. Each message has a namespace `ns`, base64 `data` and an optional target peer `to`:',
            '',
            '- `sync-step1`: a Yjs sync request; the server answers it in `replies` as a `sync-reply`.',
            '- `yjs-update`: a document update. Needs the Editor role (`403` `board_read_only`) and a connection that joined the room as an editor (`403` `board_editor_limit` when it joined read-only because of the editor limit), at most 4 MB (`413` `board_update_too_large`); malformed updates answer `400` `board_update_invalid`. Valid updates are stored and broadcast to the room.',
            '- `awareness`: cursor and presence data (up to 64 KB), forwarded to the room.',
            '',
            'Messages in other namespaces are ignored.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    async messages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RoomMessagesSchema)) dto: RoomMessagesDto) {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.relay(ctx, board, caps, dto.connection_id, dto.messages, dto.peer_id);
    }

    @Post(':id/room/leave')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Leave the live collaboration room',
        description: 'Removes one tab (`peer_id`) from the room; without `peer_id`, or when it was the last tab of the connection, the whole connection leaves. Connections that are not yours are ignored, so the call always returns `{ ok: true }`. When the last person leaves, a checkpoint of the board is saved.',
    })
    @ApiParam({ name: 'id', description: BOARD_ID })
    async leave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RoomLeaveSchema)) dto: RoomLeaveDto) {
        if (await this.docs.ownsConnection(ctx, dto.connection_id)) await this.docs.leave(id, dto.connection_id, dto.peer_id);
        return { ok: true };
    }
}

/** 21 §4, §12 — spaces, folders and the organization's Boards settings. */
@ApiTags('Boards · Spaces & settings')
@ApiBearerAuth()
@Controller('board-spaces')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardSpacesController {
    constructor(private readonly spaces: BoardSpacesService, private readonly settings: BoardSettingsService) { }

    @ApiOperation({
        summary: 'List board spaces',
        description: 'Returns the spaces you created or are a member of (directly or through a team, branch or project), sorted by name, each with `board_count` and `member_count`. Holders of `boards.spaces.manage` or `boards.boards.manage_all` see every space. Pass `archived=true` to list archived spaces instead of active ones.',
    })
    @Get()
    @RequirePermission(P.read)
    list(@CurrentOrg() ctx: OrgContext, @Query(v(z.object({ archived: z.enum(['true', 'false']).optional().describe('`true` lists archived spaces instead of active ones. Default `false`.') }))) q: { archived?: string }) {
        return this.spaces.list(ctx, { archived: q.archived === 'true' });
    }

    @ApiOperation({
        summary: 'Create a board space',
        description: "Creates a space for a team's boards and returns it with its members and folders. Each entry of `members` gets its own `role`, or `default_role` (default `EDITOR`); you are added as an editor. Optionally tie the space to a `team_id`, `branch_id` or `project_id`. Unknown members answer `404` `principal_not_found`. Records a `board_space.created` audit event.",
    })
    @Post()
    @RequirePermission(P.spaces)
    create(@CurrentOrg() ctx: OrgContext, @Body(v(CreateSpaceSchema)) dto: CreateSpaceDto) {
        return this.spaces.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get Boards settings',
        description: "Returns the organization's Boards policy: whether boards can be public to the organization (`allow_organization_wide_boards`), the general access and role new boards start with, how long automatic checkpoints are kept (`checkpoint_retention_days`, default 90), `max_board_bytes` and `max_editors_per_board`. Defaults apply until settings are saved.",
    })
    @Get('settings')
    @RequirePermission(P.read)
    getSettings(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @ApiOperation({
        summary: 'Update Boards settings',
        description: "Changes the organization's Boards policy and returns the full settings. Send only the fields to change. Turning off `allow_organization_wide_boards` stops boards from being made public to the organization; boards that already are keep their general access. Records a `board.settings_changed` audit event.",
    })
    @Patch('settings')
    @RequirePermission(P.settings)
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(v(UpdateBoardSettingsSchema)) dto: UpdateBoardSettingsDto) {
        return this.settings.update(ctx, dto);
    }

    @Get('folders')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List board folders',
        description: 'Returns the folders of a space (`space_id`), or your personal folders when `space_id` is omitted, sorted by `sort_order` and then name, each with the number of boards it holds. A space you cannot see answers `404` `board_space_not_found`.',
    })
    folders(@CurrentOrg() ctx: OrgContext, @Query(v(z.object({ space_id: z.string().uuid().optional().describe('Space whose folders to list. Omit to list your personal folders.') }))) q: { space_id?: string }) {
        return this.spaces.folders(ctx, q.space_id);
    }

    @ApiOperation({
        summary: 'Create a board folder',
        description: 'Creates a folder in a space (`space_id`; the space must be visible to you) or among your personal folders, optionally inside `parent_id`, and returns it. The parent must be in the same space or personal area (`400` `board_folder_parent_invalid`).',
    })
    @Post('folders')
    @RequirePermission(P.create)
    createFolder(@CurrentOrg() ctx: OrgContext, @Body(v(CreateFolderSchema)) dto: CreateFolderDto) {
        return this.spaces.createFolder(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a board folder',
        description: 'Renames a folder, moves it under another `parent_id` (`null` for the top level) or changes its `sort_order`, and returns it. You can change the folders of spaces visible to you and your own personal folders; other folders answer `404` `board_folder_not_found`. The new parent must be a folder of the same space or personal area, and not the folder itself or one of its sub-folders (`400` `board_folder_parent_invalid`).',
    })
    @ApiParam({ name: 'folderId', description: 'ID of the folder (UUID).' })
    @Patch('folders/:folderId')
    @RequirePermission(P.create)
    updateFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string, @Body(v(UpdateFolderSchema)) dto: UpdateFolderDto) {
        return this.spaces.updateFolder(ctx, folderId, dto);
    }

    @ApiOperation({
        summary: 'Move a board folder to the trash',
        description: 'Moves a folder to the Boards trash and returns `purge_at`. Its boards and subfolders first move up to its parent folder (or the top level), so nothing inside is trashed; restoring brings the folder back empty, where it was. `404` `board_folder_not_found` for folders you cannot change.',
    })
    @ApiParam({ name: 'folderId', description: 'ID of the folder (UUID).' })
    @Delete('folders/:folderId')
    @RequirePermission(P.create)
    deleteFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string) {
        return this.spaces.deleteFolder(ctx, folderId);
    }

    @ApiOperation({
        summary: 'Get a board space',
        description: 'Returns a space with its members (with role and display name), its folders and `can_manage`. Spaces you are not a member of answer `404` `board_space_not_found`, unless you created the space or hold `boards.spaces.manage` or `boards.boards.manage_all`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Get(':id')
    @RequirePermission(P.read)
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.get(ctx, id);
    }

    @ApiOperation({
        summary: 'Update a board space',
        description: 'Changes the name, description, icon, colour, default role or linked team, branch or project of a space; `archived: true` archives it and `archived: false` brings it back. Space membership gives no access to boards while the space is archived. Only the space creator or a holder of `boards.spaces.manage` can change a space (`403` `permission_denied`). Returns the updated space and records a `board_space.updated` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Patch(':id')
    @RequirePermission(P.read)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(UpdateSpaceSchema)) dto: UpdateSpaceDto) {
        return this.spaces.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Add a member to a board space',
        description: 'Adds a member, team, branch, project or service account to the space with a `role` (default `EDITOR`), or changes their role when they are already a member. Space members get that role on every board in the space. Only the space creator or a holder of `boards.spaces.manage` can do this (`403` `permission_denied`). Returns the updated space and records a `board_space.member_added` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Post(':id/members')
    @RequirePermission(P.read)
    addMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(SpaceMemberSchema)) dto: SpaceMemberDto) {
        return this.spaces.addMember(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Remove a member from a board space',
        description: 'Removes an entry from the members of a space. Only the space creator or a holder of `boards.spaces.manage` can do this (`403` `permission_denied`). Returns the updated space and records a `board_space.member_removed` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @ApiParam({ name: 'memberId', description: 'ID of the space membership entry (the `id` of an item in the `members` of the space, UUID).' })
    @Delete(':id/members/:memberId')
    @RequirePermission(P.read)
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.spaces.removeMember(ctx, id, memberId);
    }
}
