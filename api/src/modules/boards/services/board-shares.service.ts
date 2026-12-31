import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BoardAccessRequestStatus, BoardPrincipalType, BoardRole, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardSettingsService } from './board-settings.service';
import { CreateAccessRequestDto, CreateShareDto, UpdateShareDto } from '../dto/boards.dto';
import { boardLink, memberName, membersById, toMemberSummary } from '../utils/boards.utils';

const M = ModuleKey.BOARDS;
const E = RecordEntityType.BOARD;
const REQUEST_TTL_MS = 30 * 86_400_000;

/**
 * 21 §12 — explicit shares (members, teams, branches, project members, service accounts) and access requests.
 * Sharing needs `boards.boards.share` and the OWNER role (or EDITOR when "Editors can share" is on). Editors share up to
 * EDITOR; nobody can grant OWNER (transfer instead).
 */
@Injectable()
export class BoardSharesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
        private readonly settings: BoardSettingsService,
    ) { }

    /**
     * Editor limit (organization Boards settings `max_editors_per_board`) for a grant of the Editor role: the owner plus
     * everyone the board's live Editor shares reach (a team, branch or project share counts each of its members once;
     * a service account counts once) must stay within it. Space roles and general access are capped live, when people
     * join the editing room.
     */
    private async assertEditorLimit(ctx: OrgContext, board: { id: string; owner_membership_id: string }, grant: { principal_type: BoardPrincipalType; principal_id: string }) {
        const { max_editors_per_board: max } = await this.settings.get(ctx);
        const now = new Date();
        const shares = await this.prisma.boardShare.findMany({
            where: { board_id: board.id, role: BoardRole.EDITOR, OR: [{ expires_at: null }, { expires_at: { gt: now } }] },
            select: { principal_type: true, principal_id: true },
        });
        const grants = [...shares.filter((g) => g.principal_type !== grant.principal_type || g.principal_id !== grant.principal_id), grant];
        const people = new Set<string>([`member:${board.owner_membership_id}`]);
        for (const g of grants) {
            if (g.principal_type === BoardPrincipalType.SERVICE_ACCOUNT) people.add(`service_account:${g.principal_id}`);
            else for (const id of await this.access.membershipsOf(ctx, g.principal_type, g.principal_id)) people.add(`member:${id}`);
        }
        if (people.size > max) {
            throw new ConflictException({ message: `A board can have at most ${max} editors in this organization. Share with a lower role, or remove an editor first.`, code: 'board_editor_limit', max_editors: max, editors: people.size });
        }
    }

    /** Shares with the principal's display name (member, team, branch, project, service account). */
    async list(ctx: OrgContext, boardId: string) {
        const { board, caps } = await this.access.get(ctx, boardId);
        const rows = await this.prisma.boardShare.findMany({ where: { board_id: boardId }, orderBy: { created_at: 'asc' } });
        const ids = (t: BoardPrincipalType) => rows.filter((r) => r.principal_type === t).map((r) => r.principal_id);
        const [members, teams, branches, projects, sas] = await Promise.all([
            membersById(this.prisma, [...ids(BoardPrincipalType.MEMBER), board.owner_membership_id]),
            this.prisma.team.findMany({ where: { id: { in: ids(BoardPrincipalType.TEAM) } }, select: { id: true, name: true } }),
            this.prisma.branch.findMany({ where: { id: { in: ids(BoardPrincipalType.BRANCH) } }, select: { id: true, name: true } }),
            this.prisma.project.findMany({ where: { id: { in: ids(BoardPrincipalType.PROJECT) } }, select: { id: true, name: true } }),
            this.prisma.serviceAccount.findMany({ where: { id: { in: ids(BoardPrincipalType.SERVICE_ACCOUNT) } }, select: { id: true, name: true } }),
        ]);
        const named = new Map<string, string>([...teams, ...branches, ...projects, ...sas].map((x) => [x.id, x.name]));
        return {
            owner: members.get(board.owner_membership_id) ?? null,
            general_access: board.general_access, general_access_role: board.general_access_role, general_access_branch_id: board.general_access_branch_id,
            editors_can_share: board.editors_can_share,
            can_share: caps.can_share,
            shares: rows.map((r) => ({
                id: r.id, principal_type: r.principal_type, principal_id: r.principal_id, role: r.role, expires_at: r.expires_at, created_at: r.created_at,
                member: r.principal_type === BoardPrincipalType.MEMBER ? members.get(r.principal_id) ?? null : null,
                name: r.principal_type === BoardPrincipalType.MEMBER ? memberName(members.get(r.principal_id)) : named.get(r.principal_id) ?? 'Unknown',
            })),
        };
    }

    private assertCanShare(caps: { can_share: boolean; role: BoardRole | null; can_manage: boolean }, role?: BoardRole) {
        if (!caps.can_share) throw new ForbiddenException({ message: 'You cannot share this board', code: 'board_share_forbidden' });
        if (role === BoardRole.OWNER) throw new BadRequestException({ message: 'Transfer ownership instead of sharing as owner', code: 'board_share_owner' });
        void caps.can_manage;
    }

    async create(ctx: OrgContext, boardId: string, dto: CreateShareDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.assertCanShare(caps, dto.role);
        await this.access.assertPrincipalExists(ctx, dto.principal_type, dto.principal_id);
        if (dto.principal_type === BoardPrincipalType.MEMBER && dto.principal_id === board.owner_membership_id) {
            throw new ConflictException({ message: 'That member owns the board', code: 'board_share_owner' });
        }
        if (dto.principal_type === BoardPrincipalType.MEMBER) {
            const m = await this.prisma.membership.findFirst({ where: { id: dto.principal_id, organization_id: ctx.organization_id }, select: { status: true } });
            if (m?.status !== 'ACTIVE' && m?.status !== 'INVITED') throw new BadRequestException({ message: 'That member is not active', code: 'member_inactive' });
        }
        if (dto.role === BoardRole.EDITOR) {
            const existing = await this.prisma.boardShare.findUnique({ where: { board_id_principal_type_principal_id: { board_id: boardId, principal_type: dto.principal_type, principal_id: dto.principal_id } }, select: { role: true } });
            if (existing?.role !== BoardRole.EDITOR) await this.assertEditorLimit(ctx, board, dto);
        }
        const expires = dto.expires_at ? new Date(dto.expires_at) : null;
        const share = await this.prisma.$transaction(async (tx) => {
            const row = await tx.boardShare.upsert({
                where: { board_id_principal_type_principal_id: { board_id: boardId, principal_type: dto.principal_type, principal_id: dto.principal_id } },
                create: { board_id: boardId, principal_type: dto.principal_type, principal_id: dto.principal_id, role: dto.role, expires_at: expires, created_by_membership_id: ctx.membership_id },
                update: { role: dto.role, expires_at: expires },
            });
            await this.audit.record(ctx, 'board.share_added', { resource_type: 'board', resource_id: boardId, metadata: { principal_type: dto.principal_type, principal_id: dto.principal_id, role: dto.role, expires_at: expires } }, tx);
            return row;
        });
        // Pending requests of these people are settled by the share.
        const recipients = (await this.access.membershipsOf(ctx, dto.principal_type, dto.principal_id)).filter((id) => id !== ctx.membership_id);
        if (recipients.length) {
            await this.prisma.boardAccessRequest.updateMany({ where: { board_id: boardId, requester_membership_id: { in: recipients }, status: BoardAccessRequestStatus.PENDING }, data: { status: BoardAccessRequestStatus.APPROVED, granted_role: dto.role, decided_by_membership_id: ctx.membership_id, decided_at: new Date() } });
            void this.notifications.notify(ctx, {
                recipient_membership_ids: recipients.slice(0, 500), event_key: 'boards.board.shared', module: M,
                title: `${board.title} was shared with you`, body: dto.message ?? `You can ${dto.role === BoardRole.EDITOR ? 'edit' : dto.role === BoardRole.COMMENTER ? 'comment on' : 'view'} this board.`,
                link: boardLink(boardId), entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'recipient',
            }).catch(() => undefined);
        }
        this.events.publish(ctx, { event_key: 'boards.board.shared', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, principal_type: dto.principal_type, principal_id: dto.principal_id, role: dto.role } });
        void this.docs.notifyBoardChanged(boardId, 'access');
        return share;
    }

    async update(ctx: OrgContext, boardId: string, shareId: string, dto: UpdateShareDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.assertCanShare(caps, dto.role);
        const share = await this.prisma.boardShare.findFirst({ where: { id: shareId, board_id: boardId } });
        if (!share) throw new NotFoundException({ message: 'Share not found', code: 'board_share_not_found' });
        if (dto.role === BoardRole.EDITOR && share.role !== BoardRole.EDITOR) await this.assertEditorLimit(ctx, board, share);
        const row = await this.prisma.$transaction(async (tx) => {
            const saved = await tx.boardShare.update({ where: { id: shareId }, data: { ...(dto.role ? { role: dto.role } : {}), ...(dto.expires_at !== undefined ? { expires_at: dto.expires_at ? new Date(dto.expires_at) : null } : {}) } });
            await this.audit.record(ctx, 'board.share_changed', { resource_type: 'board', resource_id: boardId, metadata: { share_id: shareId, before: { role: share.role, expires_at: share.expires_at }, after: dto } }, tx);
            return saved;
        });
        void this.docs.notifyBoardChanged(boardId, 'access');
        return row;
    }

    async remove(ctx: OrgContext, boardId: string, shareId: string) {
        const { board, caps } = await this.access.get(ctx, boardId);
        const share = await this.prisma.boardShare.findFirst({ where: { id: shareId, board_id: boardId } });
        if (!share) throw new NotFoundException({ message: 'Share not found', code: 'board_share_not_found' });
        // Anyone may remove their own member share (leave the board).
        const ownShare = share.principal_type === BoardPrincipalType.MEMBER && share.principal_id === ctx.membership_id;
        if (!ownShare) this.assertCanShare(caps);
        await this.prisma.$transaction(async (tx) => {
            await tx.boardShare.delete({ where: { id: shareId } });
            await this.audit.record(ctx, 'board.share_revoked', { resource_type: 'board', resource_id: boardId, metadata: { principal_type: share.principal_type, principal_id: share.principal_id, role: share.role } }, tx);
        });
        this.events.publish(ctx, { event_key: 'boards.board.share_revoked', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, principal_type: share.principal_type, principal_id: share.principal_id } });
        // Open tabs re-check their role and leave when they lost access (21 §9).
        void this.docs.notifyBoardChanged(boardId, 'access');
        return { id: shareId, deleted: true };
    }

    // --- Access requests -------------------------------------------------------------------------------------------

    /** A member of the organization without access asks for it (21 §12). */
    async request(ctx: OrgContext, boardId: string, dto: CreateAccessRequestDto) {
        if (!ctx.membership_id) throw new BadRequestException({ message: 'Access requests are for members', code: 'member_required' });
        const board = await this.prisma.board.findFirst({ where: { id: boardId, organization_id: ctx.organization_id, deleted_at: null } });
        if (!board) throw new NotFoundException({ message: 'Board not found', code: 'board_not_found' });
        const p = await this.access.principals(ctx);
        const role = await this.access.roleOn(ctx, board, p);
        if (role) throw new ConflictException({ message: 'You already have access to this board', code: 'board_access_exists' });
        const existing = await this.prisma.boardAccessRequest.findFirst({ where: { board_id: boardId, requester_membership_id: ctx.membership_id, status: BoardAccessRequestStatus.PENDING } });
        if (existing) return existing;
        const row = await this.prisma.boardAccessRequest.create({
            data: { board_id: boardId, requester_membership_id: ctx.membership_id, message: dto.message ?? null, requested_role: dto.role, expires_at: new Date(Date.now() + REQUEST_TTL_MS) },
        });
        const approvers = [board.owner_membership_id];
        if (board.editors_can_share) {
            const editors = await this.prisma.boardShare.findMany({ where: { board_id: boardId, principal_type: BoardPrincipalType.MEMBER, role: BoardRole.EDITOR }, select: { principal_id: true } });
            approvers.push(...editors.map((e) => e.principal_id));
        }
        const requester = memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id));
        void this.notifications.notify(ctx, {
            recipient_membership_ids: [...new Set(approvers)], event_key: 'boards.board.access_requested', module: M,
            title: `${requester} asked for access to ${board.title}`, body: dto.message ?? null, link: `${boardLink(boardId)}?share=requests`,
            entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'owner', requires_action: true,
        }).catch(() => undefined);
        this.events.publish(ctx, { event_key: 'boards.board.access_requested', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, requester_membership_id: ctx.membership_id, role: dto.role } });
        return row;
    }

    async listRequests(ctx: OrgContext, boardId: string) {
        const { caps } = await this.access.get(ctx, boardId);
        if (!caps.can_share) return [];
        await this.prisma.boardAccessRequest.updateMany({ where: { board_id: boardId, status: BoardAccessRequestStatus.PENDING, expires_at: { lt: new Date() } }, data: { status: BoardAccessRequestStatus.EXPIRED } });
        const rows = await this.prisma.boardAccessRequest.findMany({ where: { board_id: boardId, status: BoardAccessRequestStatus.PENDING }, orderBy: { created_at: 'desc' } });
        const members = await membersById(this.prisma, rows.map((r) => r.requester_membership_id));
        return rows.map((r) => ({ ...r, requester: members.get(r.requester_membership_id) ?? null }));
    }

    async decide(ctx: OrgContext, boardId: string, requestId: string, approve: boolean, role?: BoardRole) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.assertCanShare(caps, role);
        const req = await this.prisma.boardAccessRequest.findFirst({ where: { id: requestId, board_id: boardId } });
        if (!req || req.status !== BoardAccessRequestStatus.PENDING) throw new NotFoundException({ message: 'Request not found or already decided', code: 'board_access_request_not_found' });
        const granted = approve ? (role ?? req.requested_role) : null;
        if (granted === BoardRole.EDITOR) {
            const existing = await this.prisma.boardShare.findUnique({ where: { board_id_principal_type_principal_id: { board_id: boardId, principal_type: BoardPrincipalType.MEMBER, principal_id: req.requester_membership_id } }, select: { role: true } });
            if (existing?.role !== BoardRole.EDITOR) await this.assertEditorLimit(ctx, board, { principal_type: BoardPrincipalType.MEMBER, principal_id: req.requester_membership_id });
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.boardAccessRequest.update({ where: { id: requestId }, data: { status: approve ? BoardAccessRequestStatus.APPROVED : BoardAccessRequestStatus.DECLINED, granted_role: granted, decided_by_membership_id: ctx.membership_id, decided_at: new Date() } });
            if (granted) {
                await tx.boardShare.upsert({
                    where: { board_id_principal_type_principal_id: { board_id: boardId, principal_type: BoardPrincipalType.MEMBER, principal_id: req.requester_membership_id } },
                    create: { board_id: boardId, principal_type: BoardPrincipalType.MEMBER, principal_id: req.requester_membership_id, role: granted, created_by_membership_id: ctx.membership_id },
                    update: { role: granted },
                });
            }
            await this.audit.record(ctx, approve ? 'board.access_request_approved' : 'board.access_request_declined', { resource_type: 'board', resource_id: boardId, metadata: { request_id: requestId, requester_membership_id: req.requester_membership_id, role: granted } }, tx);
        });
        void this.notifications.notify(ctx, {
            recipient_membership_ids: [req.requester_membership_id], event_key: approve ? 'boards.board.access_approved' : 'boards.board.access_declined', module: M,
            title: approve ? `You now have access to ${board.title}` : `Your request for ${board.title} was declined`, link: approve ? boardLink(boardId) : null,
            entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'recipient',
        }).catch(() => undefined);
        if (approve) void this.docs.notifyBoardChanged(boardId, 'access');
        return { id: requestId, status: approve ? 'APPROVED' : 'DECLINED', granted_role: granted };
    }

    /** People of the organization for the share picker (members, teams, branches, projects). */
    async directory(ctx: OrgContext, q?: string) {
        const term = q?.trim();
        const like = term ? { contains: term, mode: 'insensitive' as const } : undefined;
        const [members, teams, branches, projects] = await Promise.all([
            this.prisma.membership.findMany({
                where: { organization_id: ctx.organization_id, status: { in: ['ACTIVE', 'INVITED'] }, ...(like ? { user: { OR: [{ display_name: like }, { first_name: like }, { last_name: like }, { email: like }] } } : {}) },
                // Without a search the picker lists the organization's people (21 §12 share dialog).
                take: term ? 20 : 200, orderBy: [{ user: { first_name: 'asc' } }, { user: { last_name: 'asc' } }],
                select: { id: true, type: true, job_title: true, user: { select: { id: true, email: true, display_name: true, first_name: true, last_name: true, profile_photo_key: true } } },
            }),
            this.prisma.team.findMany({ where: { organization_id: ctx.organization_id, ...(like ? { name: like } : {}) }, take: term ? 10 : 50, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
            this.prisma.branch.findMany({ where: { organization_id: ctx.organization_id, ...(like ? { name: like } : {}) }, take: term ? 10 : 50, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
            this.prisma.project.findMany({ where: { organization_id: ctx.organization_id, ...(like ? { name: like } : {}) }, take: term ? 10 : 50, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
        ]);
        void BOARD_PERMS;
        return { members: members.map((m) => ({ ...toMemberSummary(m), type: m.type })), teams, branches, projects };
    }
}
