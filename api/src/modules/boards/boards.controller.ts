import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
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
const FindNodesSchema = z.object({ name: z.string().max(200).optional(), type: z.string().max(40).optional(), text: z.string().max(200).optional(), selector: z.string().max(500).optional(), limit: z.coerce.number().int().min(1).max(500).optional() });
const DirectoryQuerySchema = z.object({ q: z.string().max(100).optional() });
const KindQuerySchema = z.object({ kind: z.nativeEnum(BoardKind).optional() });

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
    @ApiOperation({ summary: 'List boards (tabs: mine, shared, organization, favorites, recent, trash, templates, all)' })
    list(@CurrentOrg() ctx: OrgContext, @Query(v(BoardListQuerySchema)) q: BoardListQuery) {
        return this.boards.list(ctx, q);
    }

    @Post()
    @RequirePermission(P.create)
    @ApiOperation({ summary: 'Create a board (blank, built-in template key, or an organization template board id)' })
    create(@CurrentOrg() ctx: OrgContext, @Body(v(CreateBoardSchema)) dto: CreateBoardDto) {
        return this.boards.create(ctx, dto);
    }

    @Get('templates')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Template gallery: built-in templates and organization templates' })
    templates(@CurrentOrg() ctx: OrgContext, @Query(v(KindQuerySchema)) q: { kind?: BoardKind }) {
        return this.boards.templates(ctx, q.kind);
    }

    @Get('tools')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'OpenPencil tool catalog (name, description, JSON schema, mutates)' })
    tools() {
        return this.content.tools();
    }

    @Get('directory')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'People, teams, branches and projects for the share picker' })
    directory(@CurrentOrg() ctx: OrgContext, @Query(v(DirectoryQuerySchema)) q: { q?: string }) {
        return this.shares.directory(ctx, q.q);
    }

    @Get('linked')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Boards linked to a record (that I can open)' })
    linked(@CurrentOrg() ctx: OrgContext, @Query(v(LinkQuerySchema)) q: { entity_type: RecordEntityType; entity_id: string }) {
        return this.links.forRecord(ctx, q.entity_type, q.entity_id);
    }

    @Post('imports')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Import .fig / SVG / Mermaid / CSV from a Document or inline text (new board or into an existing one)' })
    importFrom(@CurrentOrg() ctx: OrgContext, @Body(v(ImportSchema)) dto: ImportDto) {
        return this.transfer.import(ctx, dto);
    }

    @Post('imports/upload')
    @RequirePermission(P.read)
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
    @ApiOperation({ summary: 'Import an uploaded .fig / .svg / .csv / .mmd file' })
    importUpload(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: IncomingFile, @Body(v(ImportSchema.partial())) dto: Partial<ImportDto>) {
        return this.transfer.importUpload(ctx, file, dto);
    }

    @Get('transfers')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'My import / export jobs' })
    jobs(@CurrentOrg() ctx: OrgContext) {
        return this.transfer.jobs(ctx);
    }

    // --- One board -------------------------------------------------------------------------------------------------

    @Get(':id')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Board detail with my role, capabilities and pages (403 board_access_required → request access)' })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.get(ctx, id);
    }

    @ApiOperation({ summary: 'Update board details, placement and settings (some settings are owner only)' })
    @Patch(':id')
    @RequirePermission(P.update)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(UpdateBoardSchema)) dto: UpdateBoardDto) {
        return this.boards.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission(P.delete)
    @ApiOperation({ summary: 'Move to the Boards trash (restorable until the Boards trash period ends)' })
    trash(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.trash(ctx, id);
    }

    @ApiOperation({ summary: 'Restore a board from the trash' })
    @Post(':id/restore')
    @RequirePermission(P.delete)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.restore(ctx, id);
    }

    @Delete(':id/purge')
    @RequireAnyPermission(P.delete, 'boards.trash.manage')
    @ApiOperation({ summary: 'Delete permanently (from the trash): the owner of the board, or a Boards trash manager' })
    purge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.boards.purge(ctx, id);
    }

    @ApiOperation({ summary: 'Duplicate a board' })
    @Post(':id/duplicate')
    @RequirePermission(P.create)
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(DuplicateBoardSchema)) dto: DuplicateBoardDto) {
        return this.boards.duplicate(ctx, id, dto);
    }

    @Post(':id/transfer')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Transfer ownership (owner or admin)' })
    transferOwner(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(TransferBoardSchema)) dto: TransferBoardDto) {
        return this.boards.transfer(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Set general access (restricted or organization-wide)' })
    @Put(':id/general-access')
    @RequirePermission(P.share)
    generalAccess(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(GeneralAccessSchema)) dto: GeneralAccessDto) {
        return this.boards.setGeneralAccess(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Add or remove a board from my favorites' })
    @Put(':id/favorite')
    @RequirePermission(P.read)
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(FavoriteSchema)) dto: { favorite: boolean }) {
        return this.boards.setFavorite(ctx, id, dto.favorite);
    }

    @ApiOperation({ summary: 'Board preview image (returns SVG)' })
    @Get(':id/preview.svg')
    @RequirePermission(P.read)
    @Header('Content-Type', 'image/svg+xml')
    @Header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:")
    @Header('Cache-Control', 'private, max-age=30')
    async preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return (await this.boards.preview(ctx, id)) ?? '<svg xmlns="http://www.w3.org/2000/svg"/>';
    }

    // --- Sharing ---------------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'List the board owner, shares and general access' })
    @Get(':id/shares')
    @RequirePermission(P.read)
    listShares(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.shares.list(ctx, id);
    }

    @ApiOperation({ summary: 'Share the board with a member, team, branch, project or service account' })
    @Post(':id/shares')
    @RequirePermission(P.share)
    addShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateShareSchema)) dto: CreateShareDto) {
        return this.shares.create(ctx, id, dto);
    }

    @ApiOperation({ summary: "Change a share's role or expiry" })
    @Patch(':id/shares/:shareId')
    @RequirePermission(P.share)
    updateShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('shareId', ParseUUIDPipe) shareId: string, @Body(v(UpdateShareSchema)) dto: UpdateShareDto) {
        return this.shares.update(ctx, id, shareId, dto);
    }

    @Delete(':id/shares/:shareId')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Remove a share (sharers), or leave the board (your own member share)' })
    removeShare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('shareId', ParseUUIDPipe) shareId: string) {
        return this.shares.remove(ctx, id, shareId);
    }

    @ApiOperation({ summary: 'Request access to a board' })
    @Post(':id/access-requests')
    @RequirePermission(P.read)
    requestAccess(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateAccessRequestSchema)) dto: CreateAccessRequestDto) {
        return this.shares.request(ctx, id, dto);
    }

    @ApiOperation({ summary: 'List pending access requests (empty unless you can share)' })
    @Get(':id/access-requests')
    @RequirePermission(P.read)
    listRequests(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.shares.listRequests(ctx, id);
    }

    @ApiOperation({ summary: 'Approve an access request (optional role override)' })
    @Post(':id/access-requests/:requestId/approve')
    @RequirePermission(P.share)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('requestId', ParseUUIDPipe) requestId: string, @Body(v(DecideAccessRequestSchema)) dto: { role?: 'EDITOR' | 'COMMENTER' | 'VIEWER' }) {
        return this.shares.decide(ctx, id, requestId, true, dto.role);
    }

    @ApiOperation({ summary: 'Decline an access request' })
    @Post(':id/access-requests/:requestId/decline')
    @RequirePermission(P.share)
    decline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('requestId', ParseUUIDPipe) requestId: string) {
        return this.shares.decide(ctx, id, requestId, false);
    }

    // --- Content ---------------------------------------------------------------------------------------------------

    @Get(':id/document')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Scene graph JSON (page / node subtree, depth)' })
    document(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(DocumentQuerySchema)) q: DocumentQuery) {
        return this.content.document(ctx, id, q);
    }

    @Get(':id/outline')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Text outline of the board (pages, frames, sticky notes, text) for agents and search' })
    outline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.content.outline(ctx, id);
    }

    @ApiOperation({ summary: 'List board pages' })
    @Get(':id/pages')
    @RequirePermission(P.read)
    pages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.content.pages(ctx, id);
    }

    @ApiOperation({ summary: 'Add a page' })
    @Post(':id/pages')
    @RequirePermission(P.update)
    createPage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreatePageSchema)) dto: { name: string }) {
        return this.content.createPage(ctx, id, dto.name);
    }

    @Get(':id/nodes')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Find nodes by name / type / text or a CSS-like selector' })
    findNodes(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(FindNodesSchema)) q: z.infer<typeof FindNodesSchema>) {
        return this.content.findNodes(ctx, id, q);
    }

    @ApiOperation({ summary: 'Create a shape, text or sticky note' })
    @Post(':id/nodes')
    @RequirePermission(P.update)
    createNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateNodeSchema)) dto: CreateNodeDto) {
        return this.content.createNode(ctx, id, dto);
    }

    @Post(':id/nodes/batch')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Several tool calls as one atomic edit' })
    batch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(BatchSchema)) dto: BatchDto) {
        return this.content.batch(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Update a node' })
    @Patch(':id/nodes/:nodeId')
    @RequirePermission(P.update)
    updateNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId') nodeId: string, @Body(v(UpdateNodeSchema)) dto: UpdateNodeDto) {
        return this.content.updateNode(ctx, id, nodeId, dto);
    }

    @ApiOperation({ summary: 'Delete a node' })
    @Delete(':id/nodes/:nodeId')
    @RequirePermission(P.update)
    deleteNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId') nodeId: string) {
        return this.content.deleteNode(ctx, id, nodeId);
    }

    @Post(':id/stickies')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Add many sticky notes at once (items or pasted lines)' })
    stickies(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(StickiesBulkSchema)) dto: StickiesBulkDto) {
        return this.content.stickiesBulk(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Connect two nodes' })
    @Post(':id/connectors')
    @RequirePermission(P.update)
    connector(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ConnectorSchema)) dto: ConnectorDto) {
        return this.content.connector(ctx, id, dto);
    }

    @Post(':id/diagram')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Diagram-as-code: a Mermaid flowchart becomes shapes and connectors' })
    diagram(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(DiagramSchema)) dto: DiagramDto) {
        return this.content.diagram(ctx, id, dto);
    }

    @Post(':id/tools/run')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Run one OpenPencil tool (mutating tools need the Editor role + boards.boards.update)' })
    runTool(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ToolCallSchema)) dto: ToolCall) {
        return this.content.runTool(ctx, id, dto);
    }

    @Post(':id/render')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Render a page or node as SVG' })
    render(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RenderSchema)) dto: RenderDto) {
        return this.content.render(ctx, id, dto);
    }

    @Get(':id/code')
    @RequirePermission(P.export)
    @ApiOperation({ summary: 'Generated code (React / Tailwind / Vue / HTML) for a node' })
    code(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(CodeQuerySchema)) q: CodeQuery) {
        return this.content.code(ctx, id, q);
    }

    // --- Export ----------------------------------------------------------------------------------------------------

    @Post(':id/exports')
    @RequirePermission(P.export)
    @ApiOperation({ summary: 'Export as .fig or SVG, saved as a Document on the board; returns a signed download path' })
    exportDoc(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ExportSchema)) dto: ExportDto) {
        return this.transfer.export(ctx, id, dto);
    }

    @Get(':id/export')
    @RequirePermission(P.export)
    @ApiOperation({ summary: 'Download an export directly (.fig or SVG)' })
    async exportFile(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(ExportSchema)) q: ExportDto, @Res() res: Response) {
        const file = await this.transfer.exportBytes(ctx, id, q);
        res.setHeader('Content-Type', file.mimetype);
        res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(file.buffer);
    }

    // --- Comments --------------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'List comment threads (filter=open|resolved|mine|mentions, page)' })
    @Get(':id/comments')
    @RequirePermission(P.read)
    listComments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(v(CommentQuerySchema)) q: CommentQuery) {
        return this.comments.list(ctx, id, q);
    }

    @ApiOperation({ summary: 'Add a comment or reply to a thread' })
    @Post(':id/comments')
    @RequirePermission(P.comment)
    addComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateCommentSchema)) dto: CreateCommentDto) {
        return this.comments.create(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Edit my comment' })
    @Patch(':id/comments/:commentId')
    @RequirePermission(P.comment)
    editComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(UpdateCommentSchema)) dto: { body: string }) {
        return this.comments.update(ctx, id, commentId, dto.body);
    }

    @ApiOperation({ summary: 'Delete a comment (author or board owner)' })
    @Delete(':id/comments/:commentId')
    @RequirePermission(P.comment)
    deleteComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.comments.remove(ctx, id, commentId);
    }

    @ApiOperation({ summary: 'Resolve or reopen a comment thread' })
    @Post(':id/comments/:commentId/resolve')
    @RequirePermission(P.comment)
    resolve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(ResolveCommentSchema)) dto: { resolved: boolean }) {
        return this.comments.resolve(ctx, id, commentId, dto.resolved);
    }

    @ApiOperation({ summary: 'Toggle an emoji reaction on a comment' })
    @Post(':id/comments/:commentId/reactions')
    @RequirePermission(P.comment)
    react(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body(v(ReactionSchema)) dto: { emoji: string }) {
        return this.comments.react(ctx, id, commentId, dto.emoji);
    }

    // --- Versions --------------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'List board versions' })
    @Get(':id/versions')
    @RequirePermission(P.read)
    listVersions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.versions.list(ctx, id);
    }

    @ApiOperation({ summary: 'Save a named version' })
    @Post(':id/versions')
    @RequirePermission(P.update)
    createVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateVersionSchema)) dto: CreateVersionDto) {
        return this.versions.create(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Preview a version (pages, outline and SVG)' })
    @Get(':id/versions/:versionId')
    @RequirePermission(P.read)
    previewVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string, @Query(v(z.object({ page: z.string().max(64).optional() }))) q: { page?: string }) {
        return this.versions.preview(ctx, id, versionId, q.page);
    }

    @ApiOperation({ summary: 'Restore a version (the current state is saved first)' })
    @Post(':id/versions/:versionId/restore')
    @RequirePermission(P.update)
    restoreVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
        return this.versions.restore(ctx, id, versionId);
    }

    // --- Record links ----------------------------------------------------------------------------------------------

    @ApiOperation({ summary: 'List records linked to the board' })
    @Get(':id/links')
    @RequirePermission(P.read)
    listLinks(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.links.list(ctx, id);
    }

    @ApiOperation({ summary: 'Link a record to the board' })
    @Post(':id/links')
    @RequirePermission(P.update)
    addLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(CreateLinkSchema)) dto: CreateLinkDto) {
        return this.links.create(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Remove a record link' })
    @Delete(':id/links/:linkId')
    @RequirePermission(P.update)
    removeLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('linkId', ParseUUIDPipe) linkId: string) {
        return this.links.remove(ctx, id, linkId);
    }

    // --- Realtime room (21 §9) -------------------------------------------------------------------------------------

    @Post(':id/room/join')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Join the live room with an SSE connection id: returns role, epoch, server state vector, peers' })
    async join(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RoomJoinSchema)) dto: RoomJoinDto) {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.join(ctx, board, caps, dto.connection_id, { peer_id: dto.peer_id ?? dto.connection_id, name: dto.name ?? null, color: dto.color ?? null });
    }

    @Post(':id/room/messages')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Send collaboration messages (sync, updates, awareness); sync replies come back in the response' })
    async messages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(RoomMessagesSchema)) dto: RoomMessagesDto) {
        const { board, caps } = await this.access.get(ctx, id);
        return this.docs.relay(ctx, board, caps, dto.connection_id, dto.messages, dto.peer_id);
    }

    @Post(':id/room/leave')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Leave the live room (one tab, by peer_id; the connection leaves with its last tab)' })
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

    @ApiOperation({ summary: 'List board spaces (archived=true for archived ones)' })
    @Get()
    @RequirePermission(P.read)
    list(@CurrentOrg() ctx: OrgContext, @Query(v(z.object({ archived: z.enum(['true', 'false']).optional() }))) q: { archived?: string }) {
        return this.spaces.list(ctx, { archived: q.archived === 'true' });
    }

    @ApiOperation({ summary: 'Create a board space' })
    @Post()
    @RequirePermission(P.spaces)
    create(@CurrentOrg() ctx: OrgContext, @Body(v(CreateSpaceSchema)) dto: CreateSpaceDto) {
        return this.spaces.create(ctx, dto);
    }

    @ApiOperation({ summary: "Get the organization's Boards settings" })
    @Get('settings')
    @RequirePermission(P.read)
    getSettings(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @ApiOperation({ summary: "Update the organization's Boards settings" })
    @Patch('settings')
    @RequirePermission(P.settings)
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(v(UpdateBoardSettingsSchema)) dto: UpdateBoardSettingsDto) {
        return this.settings.update(ctx, dto);
    }

    @Get('folders')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Folders of a space (space_id) or my personal folders' })
    folders(@CurrentOrg() ctx: OrgContext, @Query(v(z.object({ space_id: z.string().uuid().optional() }))) q: { space_id?: string }) {
        return this.spaces.folders(ctx, q.space_id);
    }

    @ApiOperation({ summary: 'Create a folder in a space or among my personal folders' })
    @Post('folders')
    @RequirePermission(P.create)
    createFolder(@CurrentOrg() ctx: OrgContext, @Body(v(CreateFolderSchema)) dto: CreateFolderDto) {
        return this.spaces.createFolder(ctx, dto);
    }

    @ApiOperation({ summary: 'Rename or move a folder' })
    @Patch('folders/:folderId')
    @RequirePermission(P.create)
    updateFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string, @Body(v(UpdateFolderSchema)) dto: UpdateFolderDto) {
        return this.spaces.updateFolder(ctx, folderId, dto);
    }

    @ApiOperation({ summary: 'Move a folder to the trash (its boards and subfolders move up a level)' })
    @Delete('folders/:folderId')
    @RequirePermission(P.create)
    deleteFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string) {
        return this.spaces.deleteFolder(ctx, folderId);
    }

    @ApiOperation({ summary: 'Get a space with its members and folders' })
    @Get(':id')
    @RequirePermission(P.read)
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.get(ctx, id);
    }

    @ApiOperation({ summary: 'Update, archive or unarchive a space' })
    @Patch(':id')
    @RequirePermission(P.read)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(UpdateSpaceSchema)) dto: UpdateSpaceDto) {
        return this.spaces.update(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Add a space member or change their role' })
    @Post(':id/members')
    @RequirePermission(P.read)
    addMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(SpaceMemberSchema)) dto: SpaceMemberDto) {
        return this.spaces.addMember(ctx, id, dto);
    }

    @ApiOperation({ summary: 'Remove a space member' })
    @Delete(':id/members/:memberId')
    @RequirePermission(P.read)
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.spaces.removeMember(ctx, id, memberId);
    }
}
