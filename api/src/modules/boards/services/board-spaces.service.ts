import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BoardPrincipalType, BoardRole, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { TrashService } from '@/shared/trash/trash.service';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { CreateFolderDto, CreateSpaceDto, SpaceMemberDto, UpdateFolderDto, UpdateSpaceDto } from '../dto/boards.dto';
import { memberName, membersById } from '../utils/boards.utils';

/** 21 §4 — team spaces (members with roles) and folders (in a space, or in a member's personal area). */
@Injectable()
export class BoardSpacesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly audit: AuditService,
        private readonly trash: TrashService,
    ) { }

    /** Spaces the caller is a member of (space managers see all). */
    async list(ctx: OrgContext, opts: { archived?: boolean } = {}) {
        const p = await this.access.principals(ctx);
        const manager = ctx.can(BOARD_PERMS.spaces) || this.access.isAdmin(ctx);
        const match = this.access.principalMatch(p);
        const where: Prisma.BoardSpaceWhereInput = {
            organization_id: ctx.organization_id,
            archived_at: opts.archived ? { not: null } : null,
            ...(manager ? {} : { OR: [{ created_by_membership_id: p.membership_id ?? '' }, ...(match.length ? [{ members: { some: { OR: match as Prisma.BoardSpaceMemberWhereInput[] } } }] : [])] }),
        };
        const spaces = await this.prisma.boardSpace.findMany({ where, orderBy: { name: 'asc' }, include: { _count: { select: { boards: { where: { deleted_at: null } }, members: true } } } });
        return spaces.map((s) => ({ ...s, board_count: s._count.boards, member_count: s._count.members, _count: undefined }));
    }

    private async load(ctx: OrgContext, id: string) {
        const space = await this.prisma.boardSpace.findFirst({ where: { id, organization_id: ctx.organization_id }, include: { members: true } });
        if (!space) throw new NotFoundException({ message: 'Space not found', code: 'board_space_not_found' });
        return space;
    }

    /** Space managers (`boards.spaces.manage`) and the space creator manage it. */
    private assertManage(ctx: OrgContext, space: { created_by_membership_id: string | null }) {
        if (!ctx.can(BOARD_PERMS.spaces) && space.created_by_membership_id !== ctx.membership_id) {
            throw new ForbiddenException({ message: 'Managing spaces needs boards.spaces.manage', code: 'permission_denied', permissions: [BOARD_PERMS.spaces] });
        }
    }

    /** A space the caller can see: members, the creator, space managers and `manage_all` holders. Others get 404. */
    private async visible(ctx: OrgContext, id: string) {
        const space = await this.load(ctx, id);
        const p = await this.access.principals(ctx);
        const match = this.access.principalMatch(p);
        const isMember = space.members.some((m) => match.some((x) => x.principal_type === m.principal_type && (typeof x.principal_id === 'string' ? x.principal_id === m.principal_id : (x.principal_id as { in: string[] }).in.includes(m.principal_id))));
        if (!isMember && !ctx.can(BOARD_PERMS.spaces) && space.created_by_membership_id !== ctx.membership_id && !this.access.isAdmin(ctx)) {
            throw new NotFoundException({ message: 'Space not found', code: 'board_space_not_found' });
        }
        return space;
    }

    async get(ctx: OrgContext, id: string) {
        const space = await this.visible(ctx, id);
        const memberIds = space.members.filter((m) => m.principal_type === BoardPrincipalType.MEMBER).map((m) => m.principal_id);
        const [members, teams, folders] = await Promise.all([
            membersById(this.prisma, memberIds),
            this.prisma.team.findMany({ where: { id: { in: space.members.filter((m) => m.principal_type === BoardPrincipalType.TEAM).map((m) => m.principal_id) } }, select: { id: true, name: true } }),
            this.prisma.boardFolder.findMany({ where: { space_id: id }, orderBy: [{ sort_order: 'asc' }, { name: 'asc' }] }),
        ]);
        const teamNames = new Map(teams.map((t) => [t.id, t.name]));
        return {
            ...space,
            can_manage: ctx.can(BOARD_PERMS.spaces) || space.created_by_membership_id === ctx.membership_id,
            members: space.members.map((m) => ({ ...m, member: members.get(m.principal_id) ?? null, name: m.principal_type === BoardPrincipalType.MEMBER ? memberName(members.get(m.principal_id)) : teamNames.get(m.principal_id) ?? m.principal_type })),
            folders,
        };
    }

    async create(ctx: OrgContext, dto: CreateSpaceDto) {
        if (!ctx.can(BOARD_PERMS.spaces)) throw new ForbiddenException({ message: 'Creating spaces needs boards.spaces.manage', code: 'permission_denied', permissions: [BOARD_PERMS.spaces] });
        for (const m of dto.members) await this.access.assertPrincipalExists(ctx, m.principal_type, m.principal_id);
        const { members, ...fields } = dto;
        const space = await this.prisma.$transaction(async (tx) => {
            const row = await tx.boardSpace.create({ data: { ...fields, organization_id: ctx.organization_id, created_by_membership_id: ctx.membership_id } });
            const rows = [...members];
            if (ctx.membership_id && !rows.some((m) => m.principal_type === BoardPrincipalType.MEMBER && m.principal_id === ctx.membership_id)) rows.push({ principal_type: BoardPrincipalType.MEMBER, principal_id: ctx.membership_id, role: BoardRole.EDITOR });
            if (rows.length) await tx.boardSpaceMember.createMany({ data: rows.map((m) => ({ space_id: row.id, principal_type: m.principal_type, principal_id: m.principal_id, role: m.role ?? dto.default_role, added_by_membership_id: ctx.membership_id })), skipDuplicates: true });
            await this.audit.record(ctx, 'board_space.created', { resource_type: 'board_space', resource_id: row.id, metadata: { name: row.name } }, tx);
            return row;
        });
        return this.get(ctx, space.id);
    }

    async update(ctx: OrgContext, id: string, dto: UpdateSpaceDto) {
        const space = await this.load(ctx, id);
        this.assertManage(ctx, space);
        const { archived, ...fields } = dto;
        await this.prisma.boardSpace.update({ where: { id }, data: { ...fields, ...(archived !== undefined ? { archived_at: archived ? new Date() : null } : {}) } });
        await this.audit.record(ctx, 'board_space.updated', { resource_type: 'board_space', resource_id: id, metadata: { after: dto } });
        return this.get(ctx, id);
    }

    async addMember(ctx: OrgContext, id: string, dto: SpaceMemberDto) {
        const space = await this.load(ctx, id);
        this.assertManage(ctx, space);
        await this.access.assertPrincipalExists(ctx, dto.principal_type, dto.principal_id);
        await this.prisma.boardSpaceMember.upsert({
            where: { space_id_principal_type_principal_id: { space_id: id, principal_type: dto.principal_type, principal_id: dto.principal_id } },
            create: { space_id: id, ...dto, added_by_membership_id: ctx.membership_id }, update: { role: dto.role },
        });
        await this.audit.record(ctx, 'board_space.member_added', { resource_type: 'board_space', resource_id: id, metadata: dto });
        return this.get(ctx, id);
    }

    async removeMember(ctx: OrgContext, id: string, memberId: string) {
        const space = await this.load(ctx, id);
        this.assertManage(ctx, space);
        await this.prisma.boardSpaceMember.deleteMany({ where: { id: memberId, space_id: id } });
        await this.audit.record(ctx, 'board_space.member_removed', { resource_type: 'board_space', resource_id: id, metadata: { member_id: memberId } });
        return this.get(ctx, id);
    }

    // --- Folders ---------------------------------------------------------------------------------------------------

    async folders(ctx: OrgContext, spaceId?: string) {
        if (spaceId) await this.visible(ctx, spaceId);
        return this.prisma.boardFolder.findMany({
            where: { organization_id: ctx.organization_id, ...(spaceId ? { space_id: spaceId } : { space_id: null, owner_membership_id: ctx.membership_id ?? '' }) },
            orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
            include: { _count: { select: { boards: { where: { deleted_at: null } } } } },
        });
    }

    async createFolder(ctx: OrgContext, dto: CreateFolderDto) {
        if (dto.space_id) await this.visible(ctx, dto.space_id);
        if (dto.parent_id) await this.assertParent(ctx, { space_id: dto.space_id ?? null, owner_membership_id: dto.space_id ? null : ctx.membership_id }, dto.parent_id);
        return this.prisma.boardFolder.create({ data: { organization_id: ctx.organization_id, name: dto.name, space_id: dto.space_id ?? null, parent_id: dto.parent_id ?? null, owner_membership_id: dto.space_id ? null : ctx.membership_id } });
    }

    private async folder(ctx: OrgContext, id: string) {
        const f = await this.prisma.boardFolder.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!f) throw new NotFoundException({ message: 'Folder not found', code: 'board_folder_not_found' });
        if (!f.space_id && f.owner_membership_id !== ctx.membership_id) throw new NotFoundException({ message: 'Folder not found', code: 'board_folder_not_found' });
        if (f.space_id) await this.visible(ctx, f.space_id);
        return f;
    }

    /**
     * A parent must be a live folder of the same space (or the same member's personal area), and must not be the
     * folder itself or one of its sub-folders (that would detach the branch into a loop).
     */
    private async assertParent(ctx: OrgContext, area: { space_id: string | null; owner_membership_id: string | null }, parentId: string, movingId?: string) {
        const invalid = (message: string) => new BadRequestException({ message, code: 'board_folder_parent_invalid' });
        const parent = await this.prisma.boardFolder.findFirst({ where: { id: parentId, organization_id: ctx.organization_id }, select: { id: true, space_id: true, owner_membership_id: true } });
        if (!parent || parent.space_id !== area.space_id || (!area.space_id && parent.owner_membership_id !== area.owner_membership_id)) throw invalid('Parent folder is elsewhere');
        if (!movingId) return;
        // Walk up from the new parent: reaching the moved folder means the parent sits inside it.
        const seen = new Set<string>();
        for (let cursor: string | null = parent.id; cursor; ) {
            if (cursor === movingId) throw invalid('A folder cannot be moved into itself or one of its sub-folders');
            if (seen.has(cursor)) break;
            seen.add(cursor);
            const next: { parent_id: string | null } | null = await this.prisma.boardFolder.findFirst({ where: { id: cursor, organization_id: ctx.organization_id }, select: { parent_id: true } });
            cursor = next?.parent_id ?? null;
        }
    }

    async updateFolder(ctx: OrgContext, id: string, dto: UpdateFolderDto) {
        const f = await this.folder(ctx, id);
        if (dto.parent_id) await this.assertParent(ctx, f, dto.parent_id, id);
        return this.prisma.boardFolder.update({ where: { id }, data: dto });
    }

    /**
     * Moves the folder to the Boards trash. Its boards and sub-folders move up to its parent (or the root) first, so
     * nothing inside disappears; a restore brings the folder back, empty, where it was.
     */
    async deleteFolder(ctx: OrgContext, id: string) {
        const f = await this.folder(ctx, id);
        await this.prisma.$transaction([
            this.prisma.board.updateMany({ where: { folder_id: id }, data: { folder_id: f.parent_id } }),
            this.prisma.boardFolder.updateMany({ where: { parent_id: id }, data: { parent_id: f.parent_id } }),
        ]);
        return this.trash.moveToTrash(ctx, 'board_folder', id);
    }

    /** Trash read filter, like `folder()`: space folders, and the caller's own personal folders. */
    folderTrashScope(ctx: OrgContext): Prisma.BoardFolderWhereInput {
        return { OR: [{ space_id: { not: null } }, { owner_membership_id: ctx.membership_id ?? '' }] };
    }

    /** A folder comes back only into a live parent folder. */
    async assertFolderRestorable(parentId: string | null) {
        if (!parentId) return;
        const trashed = await this.prisma.boardFolder.count({ where: { id: parentId, deleted_at: { not: null } } });
        if (trashed) throw new ConflictException({ message: 'Restore the parent folder first', code: 'parent_in_trash' });
    }
}
