import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Board, BoardGeneralAccess, BoardKind, BoardRole, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { TrashService } from '@/shared/trash/trash.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardSettingsService } from './board-settings.service';
import { HeadlessBoardEngine } from '../engine/headless-board-engine';
import { BUILTIN_TEMPLATES, templateByKey } from '../engine/board-templates';
import { BoardListQuery, CreateBoardDto, DuplicateBoardDto, GeneralAccessDto, TransferBoardDto, UpdateBoardDto } from '../dto/boards.dto';
import { boardLink, memberName, membersById, purgeTrashedBoard, visibilityOf } from '../utils/boards.utils';
import { BoardCapabilities, BoardPrincipals } from '../interfaces/boards-access.interface';

const M = ModuleKey.BOARDS;
const E = RecordEntityType.BOARD;
/** Inline previews above this size are left out of lists (fetched on demand). */
const PREVIEW_INLINE_MAX = 60_000;

/**
 * 21 §4, §12, §20 — boards: list tabs, create (blank / built-in template / organization template), metadata,
 * owner settings, trash lifecycle, duplicate, transfer, general access and favorites.
 */
@Injectable()
export class BoardsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly engine: HeadlessBoardEngine,
        private readonly settings: BoardSettingsService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
        private readonly trashService: TrashService,
    ) { }

    // --- Reads -----------------------------------------------------------------------------------------------------

    async list(ctx: OrgContext, q: BoardListQuery) {
        const p = await this.access.principals(ctx);
        const tab = q.tab;
        const where: Prisma.BoardWhereInput = this.access.readableWhere(ctx, p, { includeDeleted: tab === 'trash' });
        const and: Prisma.BoardWhereInput[] = [];
        if (tab === 'trash') {
            and.push({ deleted_at: { not: null } });
            if (!this.access.isAdmin(ctx)) and.push({ owner_membership_id: p.membership_id ?? '' });
        }
        if (tab === 'templates') and.push({ is_template: true });
        else if (tab !== 'trash' && !q.space_id) and.push({ is_template: false });
        if (tab === 'mine') and.push({ owner_membership_id: p.membership_id ?? '' });
        if (tab === 'shared') {
            // Boards other people own that reach me: a share, a space or project role (direct), or general access (organization).
            const match = this.access.principalMatch(p);
            const direct: Prisma.BoardWhereInput[] = [
                ...(match.length ? [{ shares: { some: { OR: match as Prisma.BoardShareWhereInput[] } } }, { space: { members: { some: { OR: match as Prisma.BoardSpaceMemberWhereInput[] } } } }] : []),
                ...(p.project_ids.length ? [{ project_id: { in: p.project_ids }, project_default_role: { not: null } }] : []),
            ];
            const organization: Prisma.BoardWhereInput = { general_access: BoardGeneralAccess.ORGANIZATION };
            and.push({ owner_membership_id: { not: p.membership_id ?? '' } });
            and.push({ OR: q.access === 'direct' ? (direct.length ? direct : [{ id: '' }]) : q.access === 'organization' ? [organization] : [...direct, organization] });
        }
        if (tab === 'favorites') and.push({ favorites: { some: { membership_id: p.membership_id ?? '' } } });
        if (tab === 'recent') and.push({ views: { some: { membership_id: p.membership_id ?? '', last_viewed_at: { gt: new Date(Date.now() - 90 * 86_400_000) } } } });
        if (q.space_id) and.push({ space_id: q.space_id });
        if (q.folder_id) and.push({ folder_id: q.folder_id === 'root' ? null : q.folder_id });
        if (q.project_id) and.push({ project_id: q.project_id });
        if (q.kind) and.push({ kind: q.kind });
        if (q.owner_membership_id) and.push({ owner_membership_id: q.owner_membership_id });
        if (q.q) {
            and.push({
                OR: [
                    { title: { contains: q.q, mode: 'insensitive' } },
                    { description: { contains: q.q, mode: 'insensitive' } },
                    ...(q.deep ? [{ search_entries: { some: { OR: [{ text: { contains: q.q, mode: 'insensitive' as const } }, { name: { contains: q.q, mode: 'insensitive' as const } }] } } }] : []),
                ],
            });
        }
        const finalWhere: Prisma.BoardWhereInput = { ...where, AND: [...((where.AND as Prisma.BoardWhereInput[]) ?? []), ...and] };
        const orderBy: Prisma.BoardOrderByWithRelationInput[] =
            q.sort === 'title' ? [{ title: 'asc' }]
                : q.sort === 'created' ? [{ created_at: 'desc' }]
                    : tab === 'trash' ? [{ deleted_at: 'desc' }]
                        : [{ last_edited_at: { sort: 'desc', nulls: 'last' } }, { updated_at: 'desc' }];

        let rows: Board[];
        let total: number;
        if (tab === 'recent' || q.sort === 'viewed') {
            // Order by my last view.
            const views = await this.prisma.boardView.findMany({
                where: { membership_id: p.membership_id ?? '', board: finalWhere },
                orderBy: { last_viewed_at: 'desc' }, skip: (q.page - 1) * q.limit, take: q.limit, select: { board: true },
            });
            rows = views.map((v) => v.board);
            total = await this.prisma.boardView.count({ where: { membership_id: p.membership_id ?? '', board: finalWhere } });
        } else {
            [rows, total] = await Promise.all([
                this.prisma.board.findMany({ where: finalWhere, orderBy, skip: (q.page - 1) * q.limit, take: q.limit }),
                this.prisma.board.count({ where: finalWhere }),
            ]);
        }
        return { data: await this.summaries(ctx, rows, p), total, page: q.page, limit: q.limit };
    }

    /** List rows: owner, my role, visibility, favorite, space, small preview. */
    private async summaries(ctx: OrgContext, rows: Board[], p: BoardPrincipals) {
        if (!rows.length) return [];
        const ids = rows.map((r) => r.id);
        const [roles, members, shareCounts, favorites, spaces, views] = await Promise.all([
            this.access.rolesFor(ctx, rows, p),
            membersById(this.prisma, rows.flatMap((r) => [r.owner_membership_id, r.last_edited_by_membership_id])),
            this.prisma.boardShare.groupBy({ by: ['board_id'], where: { board_id: { in: ids } }, _count: { _all: true } }),
            this.prisma.boardFavorite.findMany({ where: { board_id: { in: ids }, membership_id: p.membership_id ?? '' }, select: { board_id: true } }),
            this.prisma.boardSpace.findMany({ where: { id: { in: rows.map((r) => r.space_id).filter((v): v is string => !!v) } }, select: { id: true, name: true, icon: true, color: true } }),
            this.prisma.boardView.findMany({ where: { board_id: { in: ids }, membership_id: p.membership_id ?? '' }, select: { board_id: true, last_viewed_at: true } }),
        ]);
        const shareMap = new Map(shareCounts.map((s) => [s.board_id, s._count._all]));
        const favSet = new Set(favorites.map((f) => f.board_id));
        const spaceMap = new Map(spaces.map((s) => [s.id, s]));
        const viewMap = new Map(views.map((v) => [v.board_id, v.last_viewed_at]));
        return rows.map((b) => {
            const role = roles.get(b.id) ?? (this.access.isAdmin(ctx) ? BoardRole.OWNER : null);
            return {
                id: b.id, title: b.title, description: b.description, kind: b.kind,
                owner: members.get(b.owner_membership_id) ?? null,
                my_role: role,
                visibility: visibilityOf(b, shareMap.get(b.id) ?? 0),
                general_access: b.general_access, general_access_role: b.general_access_role,
                share_count: shareMap.get(b.id) ?? 0,
                is_favorite: favSet.has(b.id),
                is_template: b.is_template, template_category: b.template_category,
                space: b.space_id ? spaceMap.get(b.space_id) ?? null : null,
                folder_id: b.folder_id, project_id: b.project_id,
                preview_svg: b.preview_svg && b.preview_svg.length <= PREVIEW_INLINE_MAX ? b.preview_svg : null,
                has_preview: !!b.preview_svg,
                last_edited_at: b.last_edited_at, last_edited_by: b.last_edited_by_membership_id ? members.get(b.last_edited_by_membership_id) ?? null : null,
                last_viewed_at: viewMap.get(b.id) ?? null,
                created_at: b.created_at, updated_at: b.updated_at, deleted_at: b.deleted_at,
            };
        });
    }

    /** Board detail: metadata, my role and capabilities, pages, sharing summary (21 §20 GET /boards/:id). */
    async get(ctx: OrgContext, id: string) {
        const { board, caps } = await this.access.get(ctx, id, { includeDeleted: true });
        if (board.deleted_at && !caps.can_manage) throw new NotFoundException({ message: 'Board not found', code: 'board_not_found' });
        return this.detail(ctx, board, caps);
    }

    async detail(ctx: OrgContext, board: Board, caps: BoardCapabilities) {
        const [pages, members, shares, favorite, space, settings, pendingRequests] = await Promise.all([
            this.prisma.boardPage.findMany({ where: { board_id: board.id }, orderBy: { sort_order: 'asc' }, select: { page_key: true, name: true, sort_order: true } }),
            membersById(this.prisma, [board.owner_membership_id, board.last_edited_by_membership_id]),
            this.prisma.boardShare.count({ where: { board_id: board.id } }),
            ctx.membership_id ? this.prisma.boardFavorite.findUnique({ where: { board_id_membership_id: { board_id: board.id, membership_id: ctx.membership_id } } }) : null,
            board.space_id ? this.prisma.boardSpace.findUnique({ where: { id: board.space_id }, select: { id: true, name: true, icon: true, color: true } }) : null,
            this.settings.get(ctx),
            caps.can_share ? this.prisma.boardAccessRequest.count({ where: { board_id: board.id, status: 'PENDING' } }) : 0,
        ]);
        return {
            id: board.id, title: board.title, description: board.description, kind: board.kind,
            owner: members.get(board.owner_membership_id) ?? null,
            space, folder_id: board.folder_id, project_id: board.project_id, project_default_role: board.project_default_role,
            general_access: board.general_access, general_access_role: board.general_access_role, general_access_branch_id: board.general_access_branch_id,
            visibility: visibilityOf(board, shares),
            share_count: shares,
            editors_can_share: board.editors_can_share, viewers_can_export: board.viewers_can_export, viewers_can_duplicate: board.viewers_can_duplicate,
            hand_drawn: board.hand_drawn,
            is_template: board.is_template, template_category: board.template_category,
            is_favorite: !!favorite,
            pages,
            document_epoch: board.document_epoch,
            document_bytes: board.document_bytes,
            engine_version: board.engine_version,
            last_edited_at: board.last_edited_at,
            last_edited_by: board.last_edited_by_membership_id ? members.get(board.last_edited_by_membership_id) ?? null : null,
            created_at: board.created_at, updated_at: board.updated_at, deleted_at: board.deleted_at,
            pending_access_requests: pendingRequests,
            organization_wide_allowed: settings.allow_organization_wide_boards,
            my_role: caps.role,
            capabilities: caps,
        };
    }

    /** Built-in templates and the organization's template boards (21 §4 template gallery). */
    async templates(ctx: OrgContext, kind?: BoardKind) {
        const p = await this.access.principals(ctx);
        const org = await this.prisma.board.findMany({
            where: { ...this.access.readableWhere(ctx, p), is_template: true, ...(kind ? { kind } : {}) },
            orderBy: { title: 'asc' }, take: 100,
            select: { id: true, title: true, description: true, kind: true, template_category: true, preview_svg: true },
        });
        return {
            builtin: BUILTIN_TEMPLATES.filter((t) => !kind || t.kind === kind).map(({ seed: _seed, ...t }) => t),
            organization: org.map((t) => ({ ...t, preview_svg: t.preview_svg && t.preview_svg.length <= PREVIEW_INLINE_MAX ? t.preview_svg : null })),
        };
    }

    // --- Writes ----------------------------------------------------------------------------------------------------

    private async assertPlacement(ctx: OrgContext, p: BoardPrincipals, spaceId?: string | null, folderId?: string | null) {
        if (spaceId) {
            const space = await this.prisma.boardSpace.findFirst({ where: { id: spaceId, organization_id: ctx.organization_id, archived_at: null }, include: { members: true } });
            if (!space) throw new NotFoundException({ message: 'Space not found', code: 'board_space_not_found' });
            const match = this.access.principalMatch(p);
            const member = space.members.some((m) => match.some((x) => x.principal_type === m.principal_type && (typeof x.principal_id === 'string' ? x.principal_id === m.principal_id : (x.principal_id as { in: string[] }).in.includes(m.principal_id))) && m.role !== BoardRole.VIEWER && m.role !== BoardRole.COMMENTER);
            // Guests cannot create boards in spaces they are not shared on (21 §29.8).
            if (!member && !ctx.can(BOARD_PERMS.spaces) && space.created_by_membership_id !== p.membership_id) {
                throw new ForbiddenException({ message: 'You are not an editor of this space', code: 'board_space_forbidden' });
            }
        }
        if (folderId) {
            const folder = await this.prisma.boardFolder.findFirst({ where: { id: folderId, organization_id: ctx.organization_id } });
            if (!folder) throw new NotFoundException({ message: 'Folder not found', code: 'board_folder_not_found' });
            if (folder.space_id && folder.space_id !== spaceId) throw new BadRequestException({ message: 'The folder belongs to another space', code: 'board_folder_space_mismatch' });
            if (!folder.space_id && folder.owner_membership_id !== p.membership_id) throw new ForbiddenException({ message: 'Not your folder', code: 'board_folder_forbidden' });
        }
    }

    private async assertProject(ctx: OrgContext, projectId?: string | null) {
        if (!projectId) return;
        const project = await this.prisma.project.findFirst({ where: { id: projectId, organization_id: ctx.organization_id }, select: { id: true } });
        if (!project) throw new NotFoundException({ message: 'Project not found', code: 'project_not_found' });
    }

    /** Owner of new boards: the member, or for service accounts / org API keys the space creator is not used — they need a member. */
    private ownerOf(ctx: OrgContext) {
        if (!ctx.membership_id) throw new BadRequestException({ message: 'Boards are owned by a member: use a member API key or create the board as a member', code: 'board_owner_required' });
        return ctx.membership_id;
    }

    async create(ctx: OrgContext, dto: CreateBoardDto, opts: { state?: Uint8Array; created_from?: string } = {}) {
        const owner = this.ownerOf(ctx);
        const p = await this.access.principals(ctx);
        await this.assertPlacement(ctx, p, dto.space_id, dto.folder_id);
        await this.assertProject(ctx, dto.project_id);
        const settings = await this.settings.get(ctx);

        let state = opts.state ?? null;
        let kind = dto.kind;
        let createdFrom = opts.created_from ?? null;
        if (!state && dto.template) {
            const builtin = templateByKey(dto.template);
            if (builtin) {
                kind = dto.kind ?? builtin.kind;
                createdFrom = builtin.key;
                const userName = memberName((await membersById(this.prisma, [owner])).get(owner));
                try {
                    state = await this.engine.createDocument({ pageName: 'Page 1', seed: builtin.seed, userName });
                } catch (error) {
                    throw new BadRequestException({ message: `The template could not be created: ${(error as Error).message}`, code: 'board_template_failed' });
                }
            } else if (/^[0-9a-f-]{36}$/i.test(dto.template)) {
                const { board: tpl } = await this.access.get(ctx, dto.template, { principals: p });
                if (!tpl.is_template) throw new BadRequestException({ message: 'That board is not a template', code: 'board_not_template' });
                state = await this.docs.loadState(tpl.id);
                kind = dto.kind ?? tpl.kind;
                createdFrom = tpl.id;
            } else {
                throw new NotFoundException({ message: 'Template not found', code: 'board_template_not_found' });
            }
        }
        if (!state) state = await this.engine.createDocument({ pageName: 'Page 1' });
        const boardKind = kind ?? BoardKind.WHITEBOARD;

        const orgWide = settings.allow_organization_wide_boards && settings.default_general_access === BoardGeneralAccess.ORGANIZATION;
        const board = await this.prisma.$transaction(async (tx) => {
            const created = await tx.board.create({
                data: {
                    organization_id: ctx.organization_id, title: dto.title, description: dto.description ?? null, kind: boardKind,
                    owner_membership_id: owner, created_by_membership_id: ctx.membership_id,
                    space_id: dto.space_id ?? null, folder_id: dto.folder_id ?? null,
                    project_id: dto.project_id ?? null, project_default_role: dto.project_id ? (dto.project_default_role ?? BoardRole.EDITOR) : null,
                    general_access: orgWide ? BoardGeneralAccess.ORGANIZATION : BoardGeneralAccess.RESTRICTED,
                    general_access_role: settings.default_general_access_role,
                    hand_drawn: boardKind === BoardKind.WHITEBOARD,
                    created_from_template: createdFrom,
                },
            });
            await this.docs.writeInitialState(created.id, state, tx);
            await this.audit.record(ctx, 'board.created', { resource_type: 'board', resource_id: created.id, metadata: { after: { title: created.title, kind: boardKind, template: createdFrom, space_id: created.space_id, project_id: created.project_id } } }, tx);
            return tx.board.findUniqueOrThrow({ where: { id: created.id } });
        });
        this.docs.scheduleIndex(board.id, 200);
        this.events.publish(ctx, {
            event_key: 'boards.board.created', module: M, entity_type: E, entity_id: board.id,
            payload: { title: board.title, kind: board.kind, space_id: board.space_id, project_id: board.project_id, template: createdFrom },
            activity: { summary: `created the board ${board.title}`, entity_label: board.title, project_id: board.project_id },
        });
        const caps = this.access.capabilities(ctx, board, BoardRole.OWNER);
        return this.detail(ctx, board, caps);
    }

    async update(ctx: OrgContext, id: string, dto: UpdateBoardDto) {
        const { board, caps, principals } = await this.access.get(ctx, id);
        const ownerFields: (keyof UpdateBoardDto)[] = ['editors_can_share', 'viewers_can_export', 'viewers_can_duplicate'];
        const touchesOwner = ownerFields.some((k) => dto[k] !== undefined);
        if (touchesOwner && !caps.can_manage) throw new ForbiddenException({ message: 'Only the owner can change these settings', code: 'board_owner_only' });
        const touchesContentMeta = (['title', 'description', 'kind', 'space_id', 'folder_id', 'project_id', 'project_default_role', 'hand_drawn'] as const).some((k) => dto[k] !== undefined);
        if (touchesContentMeta && !caps.can_edit && !caps.can_manage) throw new ForbiddenException({ message: 'Your board role cannot edit this board', code: 'board_read_only' });
        if ((dto.is_template !== undefined || dto.template_category !== undefined) && !ctx.can(BOARD_PERMS.templates)) {
            throw new ForbiddenException({ message: 'Publishing templates needs boards.templates.manage', code: 'permission_denied', permissions: [BOARD_PERMS.templates] });
        }
        if (dto.space_id !== undefined || dto.folder_id !== undefined) await this.assertPlacement(ctx, principals, dto.space_id !== undefined ? dto.space_id : board.space_id, dto.folder_id !== undefined ? dto.folder_id : null);
        if (dto.project_id) await this.assertProject(ctx, dto.project_id);
        const data: Prisma.BoardUpdateInput = {};
        for (const [k, v] of Object.entries(dto)) if (v !== undefined) (data as Record<string, unknown>)[k] = v;
        if (dto.space_id !== undefined && dto.folder_id === undefined && dto.space_id !== board.space_id) (data as Record<string, unknown>).folder_id = null;
        if (dto.project_id && dto.project_default_role === undefined && !board.project_default_role) (data as Record<string, unknown>).project_default_role = BoardRole.EDITOR;
        const updated = await this.prisma.$transaction(async (tx) => {
            const row = await tx.board.update({ where: { id }, data });
            await this.audit.record(ctx, 'board.updated', { resource_type: 'board', resource_id: id, metadata: { before: Object.fromEntries(Object.keys(dto).map((k) => [k, (board as Record<string, unknown>)[k]])), after: dto } }, tx);
            return row;
        });
        this.events.publish(ctx, {
            event_key: 'boards.board.updated', module: M, entity_type: E, entity_id: id,
            payload: { title: updated.title, kind: updated.kind }, changes: dto as Record<string, unknown>,
            dedupe_key: `boards.board.updated:${id}:${Math.floor(Date.now() / 60_000)}`,
        });
        void this.docs.notifyBoardChanged(id, 'metadata');
        return this.detail(ctx, updated, this.access.capabilities(ctx, updated, caps.break_glass ? null : caps.role));
    }

    /**
     * Move to the Boards trash (shared trash, type `board`): the owner (with boards.boards.delete) or an admin. Restorable
     * until the Boards trash period ends; then the daily clean-up deletes it permanently.
     */
    async trash(ctx: OrgContext, id: string) {
        const { caps } = await this.access.get(ctx, id);
        this.access.assert(caps, 'can_delete', 'Only the owner (with boards.boards.delete) can move a board to the trash');
        const res = await this.trashService.moveToTrash(ctx, 'board', id);
        void this.docs.notifyBoardChanged(id, 'deleted');
        return { id, deleted: true, purge_at: res.purge_at };
    }

    /** Restore from the trash (the board owner or an admin; the shared Boards trash restores too). */
    async restore(ctx: OrgContext, id: string) {
        const { board, caps } = await this.access.get(ctx, id, { includeDeleted: true });
        this.access.assert(caps, 'can_delete', 'Only the owner can restore this board');
        if (!board.deleted_at) return this.detail(ctx, board, caps);
        const restored = await this.prisma.$transaction(async (tx) => {
            const row = await tx.board.update({ where: { id }, data: { deleted_at: null, deleted_by_membership_id: null } });
            await this.audit.record(ctx, 'board.restored_from_trash', { resource_type: 'board', resource_id: id, metadata: { title: board.title } }, tx);
            return row;
        });
        this.events.publish(ctx, {
            event_key: 'boards.board.restored_from_trash', module: M, entity_type: E, entity_id: id,
            payload: { title: board.title }, activity: { summary: `restored board ${board.title} from the trash`, entity_label: board.title },
        });
        return this.detail(ctx, restored, this.access.capabilities(ctx, restored, caps.break_glass ? null : caps.role));
    }

    /**
     * Delete a trashed board permanently. A Boards trash manager (boards.trash.manage) goes through the shared trash; the
     * owner (with boards.boards.delete) or an admin may still delete their own trashed board. Refused during a legal hold.
     */
    async purge(ctx: OrgContext, id: string) {
        if (ctx.can('boards.trash.manage')) return this.trashService.purge(ctx, 'board', id);
        const { board, caps } = await this.access.get(ctx, id, { includeDeleted: true });
        this.access.assert(caps, 'can_delete', 'Only the owner can delete this board permanently');
        if (!board.deleted_at) throw new BadRequestException({ message: 'Move the board to the trash first', code: 'board_not_in_trash' });
        if (await this.trashService.legalHold(ctx.organization_id)) throw new ConflictException({ message: 'A legal hold is on: nothing can be deleted permanently until it is lifted (Admin → Data retention)', code: 'legal_hold' });
        await this.prisma.$transaction(async (tx) => {
            await purgeTrashedBoard(tx, board);
            await this.audit.record(ctx, 'board.purged', { resource_type: 'board', resource_id: id, metadata: { title: board.title, automatic: false } }, tx);
        });
        this.events.publish(ctx, { event_key: 'boards.board.deleted', module: M, entity_type: E, entity_id: id, payload: { title: board.title, automatic: false } });
        return { id, purged: true };
    }

    async duplicate(ctx: OrgContext, id: string, dto: DuplicateBoardDto) {
        const { board, caps } = await this.access.get(ctx, id);
        this.access.assert(caps, 'can_duplicate', 'Duplicating this board is not allowed for your role');
        const state = await this.docs.loadState(board.id);
        return this.create(ctx, {
            title: dto.title ?? `${board.title} (copy)`, description: board.description, kind: board.kind,
            space_id: dto.space_id !== undefined ? dto.space_id : board.space_id, folder_id: dto.folder_id ?? null,
            project_id: board.project_id, project_default_role: board.project_default_role,
        }, { state, created_from: board.id });
    }

    async transfer(ctx: OrgContext, id: string, dto: TransferBoardDto) {
        const { board, caps } = await this.access.get(ctx, id);
        this.access.assert(caps, 'can_manage', 'Only the owner or an admin can transfer ownership', 'board_owner_only');
        const target = await this.prisma.membership.findFirst({ where: { id: dto.membership_id, organization_id: ctx.organization_id, status: 'ACTIVE' }, select: { id: true } });
        if (!target) throw new NotFoundException({ message: 'Member not found', code: 'member_not_found' });
        const updated = await this.prisma.$transaction(async (tx) => {
            const row = await tx.board.update({ where: { id }, data: { owner_membership_id: target.id } });
            // The previous owner keeps editing through a share.
            if (board.owner_membership_id !== target.id) {
                await tx.boardShare.upsert({
                    where: { board_id_principal_type_principal_id: { board_id: id, principal_type: 'MEMBER', principal_id: board.owner_membership_id } },
                    create: { board_id: id, principal_type: 'MEMBER', principal_id: board.owner_membership_id, role: BoardRole.EDITOR, created_by_membership_id: ctx.membership_id },
                    update: { role: BoardRole.EDITOR },
                });
                await tx.boardShare.deleteMany({ where: { board_id: id, principal_type: 'MEMBER', principal_id: target.id } });
            }
            await this.audit.record(ctx, 'board.ownership_transferred', { resource_type: 'board', resource_id: id, metadata: { before: { owner_membership_id: board.owner_membership_id }, after: { owner_membership_id: target.id } } }, tx);
            return row;
        });
        void this.notifications.notify(ctx, {
            recipient_membership_ids: [target.id], event_key: 'boards.board.transferred', module: M,
            title: `You now own the board ${board.title}`, link: boardLink(id), entity_type: E, entity_id: id, entity_label: board.title, audience_reason: 'owner',
        }).catch(() => undefined);
        void this.docs.notifyBoardChanged(id, 'access');
        return this.detail(ctx, updated, this.access.capabilities(ctx, updated, ctx.membership_id === target.id ? BoardRole.OWNER : caps.break_glass ? null : BoardRole.EDITOR));
    }

    async setGeneralAccess(ctx: OrgContext, id: string, dto: GeneralAccessDto) {
        const { board, caps } = await this.access.get(ctx, id);
        if (!(caps.can_manage && ctx.can(BOARD_PERMS.share))) throw new ForbiddenException({ message: 'Only the owner (with boards.boards.share) can change general access', code: 'board_owner_only' });
        if (dto.general_access === BoardGeneralAccess.ORGANIZATION) {
            const settings = await this.settings.get(ctx);
            if (!settings.allow_organization_wide_boards) throw new ForbiddenException({ message: 'Your organization does not allow boards public to the organization', code: 'board_org_wide_disabled' });
            if (dto.general_access_branch_id) {
                const branch = await this.prisma.branch.findFirst({ where: { id: dto.general_access_branch_id, organization_id: ctx.organization_id }, select: { id: true } });
                if (!branch) throw new NotFoundException({ message: 'Branch not found', code: 'branch_not_found' });
            }
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const row = await tx.board.update({
                where: { id },
                data: {
                    general_access: dto.general_access,
                    general_access_role: dto.general_access_role ?? board.general_access_role,
                    general_access_branch_id: dto.general_access === BoardGeneralAccess.ORGANIZATION ? (dto.general_access_branch_id ?? null) : null,
                },
            });
            await this.audit.record(ctx, 'board.general_access_changed', { resource_type: 'board', resource_id: id, metadata: { before: { general_access: board.general_access, role: board.general_access_role }, after: dto } }, tx);
            return row;
        });
        this.events.publish(ctx, { event_key: 'boards.board.general_access_changed', module: M, entity_type: E, entity_id: id, payload: { title: board.title, general_access: updated.general_access, general_access_role: updated.general_access_role } });
        void this.docs.notifyBoardChanged(id, 'access');
        return this.detail(ctx, updated, caps);
    }

    async setFavorite(ctx: OrgContext, id: string, favorite: boolean) {
        await this.access.get(ctx, id);
        if (!ctx.membership_id) throw new BadRequestException({ message: 'Favorites are per member', code: 'member_required' });
        if (favorite) await this.prisma.boardFavorite.upsert({ where: { board_id_membership_id: { board_id: id, membership_id: ctx.membership_id } }, create: { board_id: id, membership_id: ctx.membership_id }, update: {} });
        else await this.prisma.boardFavorite.deleteMany({ where: { board_id: id, membership_id: ctx.membership_id } });
        return { id, is_favorite: favorite };
    }

    /** Full preview SVG of a board's first page (list cards fetch it when it was too big to inline). */
    async preview(ctx: OrgContext, id: string) {
        const { board } = await this.access.get(ctx, id);
        return board.preview_svg;
    }
}
