import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Board, BoardGeneralAccess, BoardPrincipalType, BoardRole, MembershipType, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

export const BOARD_PERMS = {
    read: 'boards.boards.read',
    create: 'boards.boards.create',
    update: 'boards.boards.update',
    delete: 'boards.boards.delete',
    share: 'boards.boards.share',
    export: 'boards.boards.export',
    manageAll: 'boards.boards.manage_all',
    comment: 'boards.comments.create',
    spaces: 'boards.spaces.manage',
    templates: 'boards.templates.manage',
    settings: 'boards.settings.manage',
    ai: 'boards.ai.use',
    scripts: 'boards.scripts.run',
} as const;

const RANK: Record<BoardRole, number> = { VIEWER: 1, COMMENTER: 2, EDITOR: 3, OWNER: 4 };
export const roleRank = (role: BoardRole | null | undefined) => (role ? RANK[role] : 0);
export const maxRole = (...roles: (BoardRole | null | undefined)[]): BoardRole | null =>
    roles.reduce<BoardRole | null>((best, r) => (roleRank(r) > roleRank(best) ? (r as BoardRole) : best), null);

/** The caller's principals, matched against shares, space members and general access (21 §12). */
export interface BoardPrincipals {
    membership_id: string | null;
    membership_type: MembershipType | null;
    service_account_id: string | null;
    team_ids: string[];
    branch_ids: string[];
    project_ids: string[];
}

/** What the caller may do on one board: board role × organization permission keys (21 §18). */
export interface BoardCapabilities {
    role: BoardRole | null;
    /** Reached only through `boards.boards.manage_all` (break-glass, audited when content is opened). */
    break_glass: boolean;
    can_view: boolean;
    can_edit: boolean;
    can_comment: boolean;
    can_share: boolean;
    can_export: boolean;
    can_duplicate: boolean;
    can_delete: boolean;
    can_manage: boolean;
}

export type BoardWithAccess = { board: Board; caps: BoardCapabilities };

/**
 * Board access for every channel (UI, REST, MCP, realtime, automation). Permission keys say WHAT a caller may do in
 * Boards at all; the board role (owner, shares, space membership, project default role, general access) says WHAT on
 * THIS board. Every boards service goes through here.
 */
@Injectable()
export class BoardsAccessService {
    constructor(private readonly prisma: PrismaService) { }

    isAdmin(ctx: OrgContext) {
        return !!ctx.scopeOf(BOARD_PERMS.manageAll)?.organization;
    }

    async principals(ctx: OrgContext): Promise<BoardPrincipals> {
        if (!ctx.membership_id) {
            return { membership_id: null, membership_type: null, service_account_id: ctx.service_account_id, team_ids: [], branch_ids: [], project_ids: [] };
        }
        const [membership, teams, branches, projects] = await Promise.all([
            this.prisma.membership.findUnique({ where: { id: ctx.membership_id }, select: { type: true } }),
            this.prisma.teamMembership.findMany({ where: { membership_id: ctx.membership_id, ended_at: null }, select: { team_id: true } }),
            this.prisma.membershipBranch.findMany({ where: { membership_id: ctx.membership_id, ended_at: null }, select: { branch_id: true } }),
            this.prisma.projectMember.findMany({ where: { membership_id: ctx.membership_id, is_active: true, left_at: null }, select: { project_id: true } }),
        ]);
        return {
            membership_id: ctx.membership_id,
            membership_type: membership?.type ?? null,
            service_account_id: ctx.service_account_id,
            team_ids: teams.map((t) => t.team_id),
            branch_ids: branches.map((b) => b.branch_id),
            project_ids: projects.map((p) => p.project_id),
        };
    }

    /** Share / space-member rows that apply to these principals. */
    principalMatch(p: BoardPrincipals): { principal_type: BoardPrincipalType | { in: BoardPrincipalType[] }; principal_id: string | { in: string[] } }[] {
        const out: { principal_type: BoardPrincipalType; principal_id: string | { in: string[] } }[] = [];
        if (p.membership_id) out.push({ principal_type: BoardPrincipalType.MEMBER, principal_id: p.membership_id });
        if (p.service_account_id) out.push({ principal_type: BoardPrincipalType.SERVICE_ACCOUNT, principal_id: p.service_account_id });
        if (p.team_ids.length) out.push({ principal_type: BoardPrincipalType.TEAM, principal_id: { in: p.team_ids } });
        if (p.branch_ids.length) out.push({ principal_type: BoardPrincipalType.BRANCH, principal_id: { in: p.branch_ids } });
        if (p.project_ids.length) out.push({ principal_type: BoardPrincipalType.PROJECT, principal_id: { in: p.project_ids } });
        return out;
    }

    /** Full members are reached by "Public (organization)"; guests and external collaborators only by shares (21 §12, §29.8). */
    private reachedByGeneralAccess(p: BoardPrincipals) {
        return !!p.membership_id && p.membership_type === MembershipType.INTERNAL;
    }

    /** Boards (not deleted unless asked) the caller can open. */
    readableWhere(ctx: OrgContext, p: BoardPrincipals, opts: { includeDeleted?: boolean } = {}): Prisma.BoardWhereInput {
        const base: Prisma.BoardWhereInput = { organization_id: ctx.organization_id, ...(opts.includeDeleted ? {} : { deleted_at: null }) };
        if (this.isAdmin(ctx)) return base;
        const now = new Date();
        const match = this.principalMatch(p);
        const or: Prisma.BoardWhereInput[] = [];
        if (p.membership_id) or.push({ owner_membership_id: p.membership_id });
        if (match.length) {
            or.push({ shares: { some: { OR: match as Prisma.BoardShareWhereInput[], AND: [{ OR: [{ expires_at: null }, { expires_at: { gt: now } }] }] } } });
            or.push({ space: { archived_at: null, members: { some: { OR: match as Prisma.BoardSpaceMemberWhereInput[] } } } });
        }
        if (p.project_ids.length) or.push({ project_id: { in: p.project_ids }, project_default_role: { not: null } });
        if (this.reachedByGeneralAccess(p)) {
            or.push({
                general_access: BoardGeneralAccess.ORGANIZATION,
                OR: [{ general_access_branch_id: null }, ...(p.branch_ids.length ? [{ general_access_branch_id: { in: p.branch_ids } }] : [])],
            });
        }
        if (!or.length) return { ...base, id: '00000000-0000-0000-0000-000000000000' };
        return { ...base, AND: [{ OR: or }] };
    }

    /** The caller's role on a board (null = no access). */
    async roleOn(ctx: OrgContext, board: Board, p: BoardPrincipals): Promise<BoardRole | null> {
        if (p.membership_id && board.owner_membership_id === p.membership_id) return BoardRole.OWNER;
        const match = this.principalMatch(p);
        const roles: (BoardRole | null)[] = [];
        if (match.length) {
            const now = new Date();
            const [shares, spaceRows] = await Promise.all([
                this.prisma.boardShare.findMany({
                    where: { board_id: board.id, OR: match as Prisma.BoardShareWhereInput[], AND: [{ OR: [{ expires_at: null }, { expires_at: { gt: now } }] }] },
                    select: { role: true },
                }),
                board.space_id
                    ? this.prisma.boardSpaceMember.findMany({ where: { space_id: board.space_id, space: { archived_at: null }, OR: match as Prisma.BoardSpaceMemberWhereInput[] }, select: { role: true } })
                    : Promise.resolve([] as { role: BoardRole }[]),
            ]);
            roles.push(...shares.map((s) => s.role), ...spaceRows.map((s) => s.role));
        }
        if (board.project_id && board.project_default_role && p.project_ids.includes(board.project_id)) roles.push(board.project_default_role);
        if (
            board.general_access === BoardGeneralAccess.ORGANIZATION && this.reachedByGeneralAccess(p)
            && (!board.general_access_branch_id || p.branch_ids.includes(board.general_access_branch_id))
        ) roles.push(board.general_access_role);
        // Only the owner holds OWNER; shares never grant it.
        const best = maxRole(...roles);
        return best === BoardRole.OWNER ? BoardRole.EDITOR : best;
    }

    /** Roles for many boards at once (lists): two queries instead of two per board. */
    async rolesFor(ctx: OrgContext, boards: Board[], p: BoardPrincipals): Promise<Map<string, BoardRole | null>> {
        const out = new Map<string, BoardRole | null>();
        if (!boards.length) return out;
        const match = this.principalMatch(p);
        const now = new Date();
        const ids = boards.map((b) => b.id);
        const spaceIds = [...new Set(boards.map((b) => b.space_id).filter((v): v is string => !!v))];
        const [shares, spaceRows] = match.length
            ? await Promise.all([
                this.prisma.boardShare.findMany({ where: { board_id: { in: ids }, OR: match as Prisma.BoardShareWhereInput[], AND: [{ OR: [{ expires_at: null }, { expires_at: { gt: now } }] }] }, select: { board_id: true, role: true } }),
                spaceIds.length ? this.prisma.boardSpaceMember.findMany({ where: { space_id: { in: spaceIds }, space: { archived_at: null }, OR: match as Prisma.BoardSpaceMemberWhereInput[] }, select: { space_id: true, role: true } }) : Promise.resolve([] as { space_id: string; role: BoardRole }[]),
            ])
            : [[] as { board_id: string; role: BoardRole }[], [] as { space_id: string; role: BoardRole }[]];
        for (const board of boards) {
            if (p.membership_id && board.owner_membership_id === p.membership_id) { out.set(board.id, BoardRole.OWNER); continue; }
            const roles: (BoardRole | null)[] = [
                ...shares.filter((s) => s.board_id === board.id).map((s) => s.role),
                ...spaceRows.filter((s) => s.space_id === board.space_id).map((s) => s.role),
            ];
            if (board.project_id && board.project_default_role && p.project_ids.includes(board.project_id)) roles.push(board.project_default_role);
            if (board.general_access === BoardGeneralAccess.ORGANIZATION && this.reachedByGeneralAccess(p) && (!board.general_access_branch_id || p.branch_ids.includes(board.general_access_branch_id))) roles.push(board.general_access_role);
            const best = maxRole(...roles);
            out.set(board.id, best === BoardRole.OWNER ? BoardRole.EDITOR : best);
        }
        return out;
    }

    capabilities(ctx: OrgContext, board: Board, role: BoardRole | null): BoardCapabilities {
        const admin = this.isAdmin(ctx);
        const breakGlass = !role && admin;
        const effective = role ?? (admin ? BoardRole.OWNER : null);
        const rank = roleRank(effective);
        const editorLike = rank >= RANK.EDITOR;
        // Facilitation lock (21 §5): only the owner and the facilitator who locked the board edit until it is unlocked.
        const lock = board.facilitation as { locked?: boolean; locked_by?: string | null } | null;
        const lockedOut = !!lock?.locked && effective !== BoardRole.OWNER && (!ctx.membership_id || lock.locked_by !== ctx.membership_id);
        return {
            role: effective,
            break_glass: breakGlass,
            can_view: rank >= RANK.VIEWER && ctx.can(BOARD_PERMS.read),
            can_edit: editorLike && ctx.can(BOARD_PERMS.update) && !board.deleted_at && !lockedOut,
            can_comment: rank >= RANK.COMMENTER && ctx.can(BOARD_PERMS.comment) && !board.deleted_at,
            can_share: ctx.can(BOARD_PERMS.share) && (effective === BoardRole.OWNER || (effective === BoardRole.EDITOR && board.editors_can_share) || admin),
            can_export: ctx.can(BOARD_PERMS.export) && (editorLike || board.viewers_can_export),
            can_duplicate: ctx.can(BOARD_PERMS.create) && (editorLike || board.viewers_can_duplicate),
            can_delete: (effective === BoardRole.OWNER && ctx.can(BOARD_PERMS.delete)) || admin,
            can_manage: effective === BoardRole.OWNER || admin,
        };
    }

    /**
     * Load a board and the caller's capabilities. Other organizations' boards (and unknown ids) are 404. A board of
     * this organization the caller cannot open is 403 `board_access_required`, which the app turns into
     * "Request access" (21 §12).
     */
    async get(ctx: OrgContext, id: string, opts: { includeDeleted?: boolean; principals?: BoardPrincipals } = {}): Promise<BoardWithAccess & { principals: BoardPrincipals }> {
        const board = await this.prisma.board.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!board || (board.deleted_at && !opts.includeDeleted)) throw new NotFoundException({ message: 'Board not found', code: 'board_not_found' });
        const principals = opts.principals ?? (await this.principals(ctx));
        const role = await this.roleOn(ctx, board, principals);
        const caps = this.capabilities(ctx, board, role);
        if (!caps.can_view) {
            const pending = principals.membership_id
                ? await this.prisma.boardAccessRequest.findFirst({ where: { board_id: board.id, requester_membership_id: principals.membership_id, status: 'PENDING' }, select: { id: true } })
                : null;
            throw new ForbiddenException({
                message: 'You do not have access to this board',
                code: 'board_access_required',
                board: { id: board.id, title: board.title },
                access_request_pending: !!pending,
                can_request: !!principals.membership_id,
            });
        }
        return { board, caps, principals };
    }

    assert(caps: BoardCapabilities, what: keyof Omit<BoardCapabilities, 'role' | 'break_glass'>, message: string, code = 'board_role_required') {
        if (!caps[what]) throw new ForbiddenException({ message, code, role: caps.role });
    }

    /** Memberships of this organization a share or mention can reach (for validation). */
    async assertPrincipalExists(ctx: OrgContext, type: BoardPrincipalType, id: string) {
        const org = ctx.organization_id;
        const found =
            type === BoardPrincipalType.MEMBER ? await this.prisma.membership.findFirst({ where: { id, organization_id: org }, select: { id: true } })
                : type === BoardPrincipalType.TEAM ? await this.prisma.team.findFirst({ where: { id, organization_id: org }, select: { id: true } })
                    : type === BoardPrincipalType.BRANCH ? await this.prisma.branch.findFirst({ where: { id, organization_id: org }, select: { id: true } })
                        : type === BoardPrincipalType.PROJECT ? await this.prisma.project.findFirst({ where: { id, organization_id: org }, select: { id: true } })
                            : await this.prisma.serviceAccount.findFirst({ where: { id, organization_id: org }, select: { id: true } });
        if (!found) throw new NotFoundException({ message: `${type.toLowerCase()} not found in this organization`, code: 'principal_not_found' });
    }

    /** Memberships covered by a set of shares (for notifications and access-change disconnects). */
    async membershipsOf(ctx: OrgContext, type: BoardPrincipalType, id: string): Promise<string[]> {
        switch (type) {
            case BoardPrincipalType.MEMBER: return [id];
            case BoardPrincipalType.TEAM: return (await this.prisma.teamMembership.findMany({ where: { team_id: id, ended_at: null }, select: { membership_id: true } })).map((r) => r.membership_id);
            case BoardPrincipalType.BRANCH: return (await this.prisma.membershipBranch.findMany({ where: { branch_id: id, ended_at: null }, select: { membership_id: true } })).map((r) => r.membership_id);
            case BoardPrincipalType.PROJECT: return (await this.prisma.projectMember.findMany({ where: { project_id: id, is_active: true, left_at: null }, select: { membership_id: true } })).map((r) => r.membership_id);
            default: return [];
        }
    }
}
