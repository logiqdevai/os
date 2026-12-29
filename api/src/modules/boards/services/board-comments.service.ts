import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BoardComment, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { CommentQuery, CreateCommentDto } from '../dto/boards.dto';
import { boardLink, memberName, membersById } from '../utils/boards.utils';

const M = ModuleKey.BOARDS;
const E = RecordEntityType.BOARD;

/**
 * 21 §11 — comments pinned to the canvas (point, node, frame), threads, mentions, reactions, resolve / reopen.
 * Reading needs VIEWER; writing needs COMMENTER + `boards.comments.create`.
 */
@Injectable()
export class BoardCommentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
    ) { }

    async list(ctx: OrgContext, boardId: string, q: CommentQuery) {
        await this.access.get(ctx, boardId);
        const where: Prisma.BoardCommentWhereInput = { board_id: boardId, parent_id: null, deleted_at: null };
        if (q.filter === 'open') where.resolved_at = null;
        if (q.filter === 'resolved') where.resolved_at = { not: null };
        if (q.filter === 'mine') where.author_membership_id = ctx.membership_id ?? '';
        if (q.filter === 'mentions') where.OR = [{ mentions: { has: ctx.membership_id ?? '' } }, { replies: { some: { mentions: { has: ctx.membership_id ?? '' } } } }];
        if (q.page) where.page_key = q.page;
        const threads = await this.prisma.boardComment.findMany({
            where, orderBy: { created_at: 'desc' }, take: 300,
            include: { reactions: true, replies: { where: { deleted_at: null }, orderBy: { created_at: 'asc' }, include: { reactions: true } } },
        });
        const members = await membersById(this.prisma, threads.flatMap((t) => [t.author_membership_id, t.resolved_by_membership_id, ...t.replies.map((r) => r.author_membership_id)]));
        const shape = (c: BoardComment & { reactions: { emoji: string; membership_id: string }[] }) => ({
            id: c.id, body: c.body, page_key: c.page_key, node_id: c.node_id, x: c.x, y: c.y, mentions: c.mentions,
            author: c.author_membership_id ? members.get(c.author_membership_id) ?? null : null,
            is_agent: !c.author_membership_id && !!c.author_service_account_id,
            resolved_at: c.resolved_at, resolved_by: c.resolved_by_membership_id ? members.get(c.resolved_by_membership_id) ?? null : null,
            task_id: c.task_id, edited_at: c.edited_at, created_at: c.created_at,
            reactions: Object.entries(c.reactions.reduce<Record<string, string[]>>((acc, r) => ((acc[r.emoji] ??= []).push(r.membership_id), acc), {})).map(([emoji, ids]) => ({ emoji, count: ids.length, mine: ids.includes(ctx.membership_id ?? '') })),
        });
        return threads.map((t) => ({ ...shape(t), replies: t.replies.map(shape) }));
    }

    async create(ctx: OrgContext, boardId: string, dto: CreateCommentDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_comment', 'Commenting needs the Commenter role or higher');
        let parent: BoardComment | null = null;
        if (dto.parent_id) {
            parent = await this.prisma.boardComment.findFirst({ where: { id: dto.parent_id, board_id: boardId, deleted_at: null } });
            if (!parent) throw new NotFoundException({ message: 'Thread not found', code: 'board_comment_not_found' });
            if (parent.parent_id) throw new BadRequestException({ message: 'Reply to the thread, not to a reply', code: 'board_comment_nested' });
        }
        // Mentions must be members of this organization (mentioning someone without access is allowed; they get a hint to request it).
        const mentions = dto.mentions.length
            ? (await this.prisma.membership.findMany({ where: { id: { in: dto.mentions }, organization_id: ctx.organization_id }, select: { id: true } })).map((m) => m.id)
            : [];
        const comment = await this.prisma.$transaction(async (tx) => {
            const row = await tx.boardComment.create({
                data: {
                    board_id: boardId, parent_id: parent?.id ?? null, body: dto.body, mentions,
                    page_key: parent ? parent.page_key : dto.page_key ?? null, node_id: parent ? parent.node_id : dto.node_id ?? null,
                    x: parent ? parent.x : dto.x ?? null, y: parent ? parent.y : dto.y ?? null,
                    author_membership_id: ctx.membership_id, author_service_account_id: ctx.service_account_id,
                },
            });
            if (parent?.resolved_at) await tx.boardComment.update({ where: { id: parent.id }, data: { resolved_at: null, resolved_by_membership_id: null } });
            await this.audit.record(ctx, 'board.comment_created', { resource_type: 'board_comment', resource_id: row.id, metadata: { board_id: boardId, parent_id: parent?.id ?? null } }, tx);
            return row;
        });
        const author = memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id ?? ''));
        const link = boardLink(boardId, { page: comment.page_key ?? undefined }) + `${comment.page_key ? '&' : '?'}comment=${parent?.id ?? comment.id}`;
        const excerpt = dto.body.length > 140 ? `${dto.body.slice(0, 140)}…` : dto.body;
        if (mentions.length) {
            void this.notifications.notify(ctx, {
                recipient_membership_ids: mentions, event_key: 'boards.comment.mentioned', module: M, title: `${author} mentioned you on ${board.title}`, body: excerpt,
                link, entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'mention',
            }).catch(() => undefined);
        }
        const threadPeople = parent
            ? [...new Set([parent.author_membership_id, ...(await this.prisma.boardComment.findMany({ where: { parent_id: parent.id }, select: { author_membership_id: true } })).map((r) => r.author_membership_id)])]
            : [board.owner_membership_id];
        const others = threadPeople.filter((m): m is string => !!m && m !== ctx.membership_id && !mentions.includes(m));
        if (others.length) {
            void this.notifications.notify(ctx, {
                recipient_membership_ids: others, event_key: parent ? 'boards.comment.replied' : 'boards.comment.created', module: M,
                title: parent ? `${author} replied on ${board.title}` : `${author} commented on ${board.title}`, body: excerpt,
                link, entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: parent ? 'watcher' : 'owner',
            }).catch(() => undefined);
        }
        this.events.publish(ctx, { event_key: 'boards.comment.created', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, comment_id: comment.id, parent_id: parent?.id ?? null, node_id: comment.node_id, body: excerpt } });
        void this.docs.notifyComments(boardId, parent?.id ?? comment.id);
        return comment;
    }

    private async own(ctx: OrgContext, boardId: string, commentId: string) {
        const { caps, board } = await this.access.get(ctx, boardId);
        const comment = await this.prisma.boardComment.findFirst({ where: { id: commentId, board_id: boardId, deleted_at: null } });
        if (!comment) throw new NotFoundException({ message: 'Comment not found', code: 'board_comment_not_found' });
        return { caps, board, comment };
    }

    async update(ctx: OrgContext, boardId: string, commentId: string, body: string) {
        const { comment } = await this.own(ctx, boardId, commentId);
        if (comment.author_membership_id !== ctx.membership_id) throw new ForbiddenException({ message: 'Only the author can edit a comment', code: 'board_comment_author_only' });
        const row = await this.prisma.boardComment.update({ where: { id: commentId }, data: { body, edited_at: new Date() } });
        void this.docs.notifyComments(boardId, comment.parent_id ?? comment.id);
        return row;
    }

    async remove(ctx: OrgContext, boardId: string, commentId: string) {
        const { comment, caps } = await this.own(ctx, boardId, commentId);
        if (comment.author_membership_id !== ctx.membership_id && !caps.can_manage) throw new ForbiddenException({ message: 'Only the author or the board owner can delete a comment', code: 'board_comment_author_only' });
        await this.prisma.$transaction(async (tx) => {
            await tx.boardComment.update({ where: { id: commentId }, data: { deleted_at: new Date() } });
            await this.audit.record(ctx, 'board.comment_deleted', { resource_type: 'board_comment', resource_id: commentId, metadata: { board_id: boardId } }, tx);
        });
        void this.docs.notifyComments(boardId, comment.parent_id ?? comment.id);
        return { id: commentId, deleted: true };
    }

    async resolve(ctx: OrgContext, boardId: string, commentId: string, resolved: boolean) {
        const { comment, caps, board } = await this.own(ctx, boardId, commentId);
        this.access.assert(caps, 'can_comment', 'Resolving needs the Commenter role or higher');
        if (comment.parent_id) throw new BadRequestException({ message: 'Resolve the thread, not a reply', code: 'board_comment_nested' });
        const row = await this.prisma.boardComment.update({ where: { id: commentId }, data: resolved ? { resolved_at: new Date(), resolved_by_membership_id: ctx.membership_id } : { resolved_at: null, resolved_by_membership_id: null } });
        if (resolved) this.events.publish(ctx, { event_key: 'boards.comment.resolved', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, comment_id: commentId } });
        void this.docs.notifyComments(boardId, commentId);
        return row;
    }

    async react(ctx: OrgContext, boardId: string, commentId: string, emoji: string) {
        const { caps, comment } = await this.own(ctx, boardId, commentId);
        this.access.assert(caps, 'can_comment', 'Reacting needs the Commenter role or higher');
        if (!ctx.membership_id) throw new BadRequestException({ message: 'Reactions are per member', code: 'member_required' });
        const existing = await this.prisma.boardCommentReaction.findUnique({ where: { comment_id_membership_id_emoji: { comment_id: commentId, membership_id: ctx.membership_id, emoji } } });
        if (existing) await this.prisma.boardCommentReaction.delete({ where: { id: existing.id } });
        else await this.prisma.boardCommentReaction.create({ data: { comment_id: commentId, membership_id: ctx.membership_id, emoji } });
        void this.docs.notifyComments(boardId, comment.parent_id ?? comment.id);
        return { emoji, active: !existing };
    }
}
