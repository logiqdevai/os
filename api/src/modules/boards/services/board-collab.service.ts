import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Board, BoardFrameDevStatus, BoardReviewStatus, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { BOARD_PERMS, BoardsAccessService, roleRank } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { BoardLibraryEngine } from '../engine/board-library-engine';
import {
    CastVoteDto, CreateReviewDto, FacilitationDto, FacilitationState, LibraryInsertDto, LibraryUpdateDto, PublishLibraryDto, ReviewDecisionDto, ReviewListQuery, SetFrameStatusDto, StartVoteDto,
} from '../dto/board-collab.dto';
import { boardLink, memberName, membersById } from '../utils/boards.utils';
import { LibraryManifestJson } from '../engine/interfaces/board-library-engine.interface';
import { BoardCapabilities } from '../interfaces/boards-access.interface';

const M = ModuleKey.BOARDS;
const E = RecordEntityType.BOARD;
export const REVIEWS_PERM = 'boards.reviews.manage';
export const LIBRARIES_PERM = 'boards.libraries.manage';
const EMPTY_FACILITATION: FacilitationState = { timer: null, spotlight: null, private_mode: false, locked: false, locked_by: null, hide_cursors: false };

/**
 * 21 §5 / §7 / §11 — collaboration around a board's content that lives outside the document: design reviews with
 * per-frame decisions tied to a version, frame dev status (auto "changed after ready" by content fingerprint, linked
 * Task), published libraries and subscriptions, time-boxed voting and facilitation (timer, spotlight, private mode,
 * lock, hidden cursors). Every channel (REST, MCP, automation) goes through here; every write is audited and pushed to
 * open tabs as `boards.board.changed` with the part that changed.
 */
@Injectable()
export class BoardCollabService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly libraries: BoardLibraryEngine,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
    ) { }

    private requireKey(ctx: OrgContext, key: string, message: string) {
        if (!ctx.can(key)) throw new ForbiddenException({ message, code: 'permission_denied', permissions: [key] });
    }

    private facilitator(caps: BoardCapabilities) {
        if (roleRank(caps.role) < roleRank('EDITOR') || !caps.can_view) throw new ForbiddenException({ message: 'Facilitation needs the Editor role or higher', code: 'board_role_required', role: caps.role });
    }

    private async latestVersionId(boardId: string) {
        return (await this.prisma.boardVersion.findFirst({ where: { board_id: boardId }, orderBy: { created_at: 'desc' }, select: { id: true } }))?.id ?? null;
    }

    // ------------------------------------------------------------------ Design review

    async listReviews(ctx: OrgContext, boardId: string, q: ReviewListQuery) {
        await this.access.get(ctx, boardId);
        const rows = await this.prisma.boardReview.findMany({
            where: { board_id: boardId, ...(q.status !== 'all' ? { status: q.status } : {}) },
            orderBy: { created_at: 'desc' }, take: 100, include: { decisions: { orderBy: { created_at: 'asc' } } },
        });
        const members = await membersById(this.prisma, rows.flatMap((r) => [r.requested_by_membership_id, ...r.reviewer_membership_ids, ...r.decisions.map((d) => d.reviewer_membership_id)]));
        const person = (id: string | null) => (id ? { membership_id: id, name: memberName(members.get(id)) } : null);
        return rows.map((r) => ({
            id: r.id, title: r.title, message: r.message, page_key: r.page_key, node_ids: r.node_ids, status: r.status, due_at: r.due_at,
            version_id: r.version_id, requested_by: person(r.requested_by_membership_id), closed_at: r.closed_at, created_at: r.created_at,
            reviewers: r.reviewer_membership_ids.map((id) => person(id)!),
            decisions: r.decisions.map((d) => ({ node_id: d.node_id, reviewer: person(d.reviewer_membership_id), decision: d.decision, note: d.note, version_id: d.version_id, at: d.updated_at })),
            i_am_reviewer: !!ctx.membership_id && r.reviewer_membership_ids.includes(ctx.membership_id),
        }));
    }

    async createReview(ctx: OrgContext, boardId: string, dto: CreateReviewDto) {
        this.requireKey(ctx, REVIEWS_PERM, 'Requesting a design review needs boards.reviews.manage');
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_comment', 'Requesting a review needs the Commenter role or higher');
        const reviewers = (await this.prisma.membership.findMany({ where: { id: { in: dto.reviewer_membership_ids }, organization_id: ctx.organization_id }, select: { id: true } })).map((m) => m.id);
        if (!reviewers.length) throw new BadRequestException({ message: 'Pick at least one reviewer from this organization', code: 'board_review_no_reviewers' });
        const version_id = await this.latestVersionId(boardId);
        const review = await this.prisma.$transaction(async (tx) => {
            const row = await tx.boardReview.create({
                data: { board_id: boardId, title: dto.title, message: dto.message ?? null, page_key: dto.page_key ?? null, node_ids: [...new Set(dto.node_ids)], reviewer_membership_ids: reviewers, due_at: dto.due_at ?? null, version_id, requested_by_membership_id: ctx.membership_id },
            });
            // Frames under review show "In review" unless they are already further along.
            for (const node_id of row.node_ids) {
                await tx.boardFrameStatus.upsert({
                    where: { board_id_node_id: { board_id: boardId, node_id } },
                    create: { board_id: boardId, node_id, page_key: row.page_key, status: 'IN_REVIEW', set_by_membership_id: ctx.membership_id },
                    update: {},
                });
            }
            await this.audit.record(ctx, 'board.review_requested', { resource_type: 'board_review', resource_id: row.id, metadata: { board_id: boardId, node_ids: row.node_ids, reviewers } }, tx);
            return row;
        });
        const author = memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id ?? ''));
        void this.notifications.notify(ctx, {
            recipient_membership_ids: reviewers.filter((r) => r !== ctx.membership_id), event_key: 'boards.review.requested', module: M,
            title: `${author} asked you to review ${dto.title}`, body: dto.message ?? `${review.node_ids.length} frame(s) on ${board.title}`,
            link: boardLink(boardId, { page: review.page_key ?? undefined, node: review.node_ids[0] }), entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'assignee',
        }).catch(() => undefined);
        this.events.publish(ctx, { event_key: 'boards.review.requested', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, review_id: review.id, node_ids: review.node_ids, reviewers } });
        void this.docs.notifyBoardChanged(boardId, 'reviews');
        void this.docs.notifyBoardChanged(boardId, 'frames');
        return { id: review.id, version_id };
    }

    async decide(ctx: OrgContext, boardId: string, reviewId: string, dto: ReviewDecisionDto) {
        this.requireKey(ctx, REVIEWS_PERM, 'Deciding on a design review needs boards.reviews.manage');
        const { board } = await this.access.get(ctx, boardId);
        const review = await this.prisma.boardReview.findFirst({ where: { id: reviewId, board_id: boardId } });
        if (!review) throw new NotFoundException({ message: 'Review not found', code: 'board_review_not_found' });
        if (review.status === 'CANCELLED') throw new ConflictException({ message: 'This review was cancelled', code: 'board_review_closed' });
        if (!ctx.membership_id || !review.reviewer_membership_ids.includes(ctx.membership_id)) throw new ForbiddenException({ message: 'Only the requested reviewers can decide', code: 'board_review_not_reviewer' });
        const nodes = dto.node_id ? [dto.node_id] : review.node_ids;
        if (dto.node_id && !review.node_ids.includes(dto.node_id)) throw new BadRequestException({ message: 'That frame is not part of the review', code: 'board_review_frame_unknown' });
        const version_id = await this.latestVersionId(boardId);
        const status = await this.prisma.$transaction(async (tx) => {
            for (const node_id of nodes) {
                await tx.boardReviewDecision.upsert({
                    where: { review_id_node_id_reviewer_membership_id: { review_id: reviewId, node_id, reviewer_membership_id: ctx.membership_id! } },
                    create: { review_id: reviewId, node_id, reviewer_membership_id: ctx.membership_id!, decision: dto.decision, note: dto.note ?? null, version_id },
                    update: { decision: dto.decision, note: dto.note ?? null, version_id },
                });
            }
            // The review is approved once every reviewer approved every frame; any "changes requested" marks it so.
            const all = await tx.boardReviewDecision.findMany({ where: { review_id: reviewId } });
            const changes = all.some((d) => d.decision === 'CHANGES_REQUESTED');
            const approvedAll = review.node_ids.every((n) => review.reviewer_membership_ids.every((r) => all.some((d) => d.node_id === n && d.reviewer_membership_id === r && d.decision === 'APPROVED')));
            const next: BoardReviewStatus = changes ? 'CHANGES_REQUESTED' : approvedAll ? 'APPROVED' : 'OPEN';
            await tx.boardReview.update({ where: { id: reviewId }, data: { status: next, closed_at: next === 'APPROVED' ? new Date() : null } });
            await this.audit.record(ctx, dto.decision === 'APPROVED' ? 'board.frame_approved' : 'board.frame_changes_requested', { resource_type: 'board_review', resource_id: reviewId, metadata: { board_id: boardId, node_ids: nodes, version_id, note: dto.note ?? null } }, tx);
            return next;
        });
        const author = memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id ?? ''));
        if (review.requested_by_membership_id && review.requested_by_membership_id !== ctx.membership_id) {
            void this.notifications.notify(ctx, {
                recipient_membership_ids: [review.requested_by_membership_id], event_key: dto.decision === 'APPROVED' ? 'boards.review.approved' : 'boards.review.changes_requested', module: M,
                title: `${author} ${dto.decision === 'APPROVED' ? 'approved' : 'requested changes on'} ${review.title}`, body: dto.note ?? board.title,
                link: boardLink(boardId, { page: review.page_key ?? undefined, node: nodes[0] }), entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'owner',
            }).catch(() => undefined);
        }
        this.events.publish(ctx, { event_key: dto.decision === 'APPROVED' ? 'boards.frame.approved' : 'boards.frame.changes_requested', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, review_id: reviewId, node_ids: nodes, status } });
        void this.docs.notifyBoardChanged(boardId, 'reviews');
        return { status, version_id };
    }

    async cancelReview(ctx: OrgContext, boardId: string, reviewId: string) {
        this.requireKey(ctx, REVIEWS_PERM, 'Managing design reviews needs boards.reviews.manage');
        const { caps } = await this.access.get(ctx, boardId);
        const review = await this.prisma.boardReview.findFirst({ where: { id: reviewId, board_id: boardId } });
        if (!review) throw new NotFoundException({ message: 'Review not found', code: 'board_review_not_found' });
        if (review.requested_by_membership_id !== ctx.membership_id && !caps.can_manage) throw new ForbiddenException({ message: 'Only the requester or the board owner can cancel a review', code: 'board_role_required' });
        await this.prisma.$transaction(async (tx) => {
            await tx.boardReview.update({ where: { id: reviewId }, data: { status: 'CANCELLED', closed_at: new Date() } });
            await this.audit.record(ctx, 'board.review_cancelled', { resource_type: 'board_review', resource_id: reviewId, metadata: { board_id: boardId } }, tx);
        });
        void this.docs.notifyBoardChanged(boardId, 'reviews');
        return { ok: true };
    }

    // ------------------------------------------------------------------ Frame dev status

    /** Frame statuses; ready frames whose content changed since are moved to CHANGED_AFTER_READY first. */
    async listFrames(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        let rows = await this.prisma.boardFrameStatus.findMany({ where: { board_id: boardId }, orderBy: { changed_at: 'desc' } });
        const ready = rows.filter((r) => r.status === 'READY_FOR_DEV' && r.ready_fingerprint);
        if (ready.length) {
            const now = await this.libraries.fingerprints(await this.docs.loadState(boardId), ready.map((r) => r.node_id));
            const changed = ready.filter((r) => now.get(r.node_id) !== r.ready_fingerprint);
            if (changed.length) {
                await this.prisma.boardFrameStatus.updateMany({ where: { id: { in: changed.map((r) => r.id) } }, data: { status: 'CHANGED_AFTER_READY', changed_at: new Date() } });
                for (const r of changed) this.events.publish(ctx, { event_key: 'boards.frame.status_changed', module: M, entity_type: E, entity_id: boardId, payload: { node_id: r.node_id, name: r.name, status: 'CHANGED_AFTER_READY', task_id: r.task_id } });
                rows = await this.prisma.boardFrameStatus.findMany({ where: { board_id: boardId }, orderBy: { changed_at: 'desc' } });
            }
        }
        const tasks = await this.prisma.task.findMany({ where: { id: { in: rows.map((r) => r.task_id).filter((t): t is string => !!t) }, organization_id: ctx.organization_id }, select: { id: true, title: true } });
        const members = await membersById(this.prisma, rows.map((r) => r.set_by_membership_id));
        return rows.map((r) => ({
            node_id: r.node_id, page_key: r.page_key, name: r.name, status: r.status, changed_at: r.changed_at,
            set_by: r.set_by_membership_id ? { membership_id: r.set_by_membership_id, name: memberName(members.get(r.set_by_membership_id)) } : null,
            task: r.task_id ? tasks.find((t) => t.id === r.task_id) ?? null : null,
        }));
    }

    async setFrameStatus(ctx: OrgContext, boardId: string, nodeId: string, dto: SetFrameStatusDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Changing a frame status needs the Editor role');
        if (dto.task_id) {
            const task = await this.prisma.task.findFirst({ where: { id: dto.task_id, organization_id: ctx.organization_id }, select: { id: true } });
            if (!task) throw new NotFoundException({ message: 'Task not found', code: 'task_not_found' });
        }
        const fingerprint = dto.status === 'READY_FOR_DEV' ? (await this.libraries.fingerprints(await this.docs.loadState(boardId), [nodeId])).get(nodeId) : null;
        if (dto.status === 'READY_FOR_DEV' && !fingerprint) throw new NotFoundException({ message: 'Frame not found on the board', code: 'board_node_not_found' });
        const row = await this.prisma.$transaction(async (tx) => {
            const data = {
                status: dto.status as BoardFrameDevStatus, set_by_membership_id: ctx.membership_id, changed_at: new Date(), ready_fingerprint: fingerprint ?? null,
                ...(dto.name !== undefined ? { name: dto.name } : {}), ...(dto.page_key !== undefined ? { page_key: dto.page_key } : {}), ...(dto.task_id !== undefined ? { task_id: dto.task_id } : {}),
            };
            const saved = await tx.boardFrameStatus.upsert({ where: { board_id_node_id: { board_id: boardId, node_id: nodeId } }, create: { board_id: boardId, node_id: nodeId, ...data }, update: data });
            await this.audit.record(ctx, 'board.frame_status_changed', { resource_type: 'board', resource_id: boardId, metadata: { node_id: nodeId, status: dto.status, task_id: saved.task_id } }, tx);
            return saved;
        });
        this.events.publish(ctx, { event_key: 'boards.frame.status_changed', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, node_id: nodeId, name: row.name, status: row.status, task_id: row.task_id } });
        if (dto.status === 'READY_FOR_DEV' && board.owner_membership_id && board.owner_membership_id !== ctx.membership_id) {
            void this.notifications.notify(ctx, {
                recipient_membership_ids: [board.owner_membership_id], event_key: 'boards.frame.ready', module: M, title: `${row.name ?? 'A frame'} is ready for dev`, body: board.title,
                link: boardLink(boardId, { page: row.page_key ?? undefined, node: nodeId }), entity_type: E, entity_id: boardId, entity_label: board.title, audience_reason: 'owner',
            }).catch(() => undefined);
        }
        void this.docs.notifyBoardChanged(boardId, 'frames');
        return { node_id: nodeId, status: row.status, task_id: row.task_id };
    }

    // ------------------------------------------------------------------ Libraries

    /** Libraries of the organization the caller can see (archived ones hidden) and this board's subscriptions. */
    /**
     * Libraries the caller may see and use (21 §7): a library is published to the organization's full members, like a
     * board that is public to the organization. Guests, external collaborators and service accounts only see the
     * libraries of boards they can open; `manage_all` holders see all.
     */
    private async libraryScope(ctx: OrgContext): Promise<Prisma.BoardLibraryWhereInput> {
        const p = await this.access.principals(ctx);
        if (this.access.isAdmin(ctx) || this.access.reachedByGeneralAccess(p)) return {};
        return { board: this.access.readableWhere(ctx, p) };
    }

    async listLibraries(ctx: OrgContext, boardId?: string) {
        if (boardId) await this.access.get(ctx, boardId);
        const libs = await this.prisma.boardLibrary.findMany({
            where: { organization_id: ctx.organization_id, archived_at: null, ...(await this.libraryScope(ctx)) }, orderBy: { name: 'asc' },
            include: { board: { select: { id: true, title: true, deleted_at: true } }, versions: { orderBy: { version: 'desc' }, take: 1, select: { manifest: true, created_at: true, notes: true } } },
        });
        const subs = boardId ? await this.prisma.boardLibrarySubscription.findMany({ where: { board_id: boardId } }) : [];
        return libs.filter((l) => !l.board.deleted_at).map((l) => {
            const manifest = l.versions[0]?.manifest as unknown as LibraryManifestJson | undefined;
            const sub = subs.find((s) => s.library_id === l.id);
            return {
                id: l.id, name: l.name, description: l.description, board_id: l.board_id, board_title: l.board.title, latest_version: l.latest_version,
                published_at: l.versions[0]?.created_at ?? null, notes: l.versions[0]?.notes ?? null,
                assets: (manifest?.assets ?? []).map((a) => ({ key: a.key, type: a.type, name: a.name, description: a.description })),
                subscribed: !!sub, accepted_version: sub?.accepted_version ?? null, update_available: !!sub && sub.accepted_version < l.latest_version,
            };
        });
    }

    async publishable(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        const library = await this.prisma.boardLibrary.findUnique({ where: { board_id: boardId } });
        return { library: library ? { id: library.id, name: library.name, description: library.description, latest_version: library.latest_version, archived: !!library.archived_at } : null, ...(await this.libraries.publishable(await this.docs.loadState(boardId))) };
    }

    async publish(ctx: OrgContext, boardId: string, dto: PublishLibraryDto) {
        this.requireKey(ctx, LIBRARIES_PERM, 'Publishing a library needs boards.libraries.manage');
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Publishing a library needs the Editor role on the board');
        const existing = await this.prisma.boardLibrary.findUnique({ where: { board_id: boardId } });
        const name = dto.name ?? existing?.name ?? board.title;
        const library = existing ?? (await this.prisma.boardLibrary.create({ data: { organization_id: ctx.organization_id, board_id: boardId, name, description: dto.description ?? null, published_by_membership_id: ctx.membership_id } }));
        let published: { bytes: Buffer; manifest: LibraryManifestJson };
        try {
            published = await this.docs.edit(ctx, board, caps, (s) => this.libraries.publishIn(s, { libraryId: library.id, name, description: dto.description ?? library.description ?? undefined }));
        } catch (e) {
            if (!existing) await this.prisma.boardLibrary.delete({ where: { id: library.id } }).catch(() => undefined);
            const err = e as Error & { code?: string };
            if (err.code === 'board_library_empty') throw new BadRequestException({ message: err.message, code: err.code });
            throw e;
        }
        const version = await this.prisma.$transaction(async (tx) => {
            const lib = await tx.boardLibrary.update({ where: { id: library.id }, data: { latest_version: { increment: 1 }, name, ...(dto.description !== undefined ? { description: dto.description } : {}), archived_at: null, published_by_membership_id: ctx.membership_id } });
            await tx.boardLibraryVersion.create({ data: { library_id: library.id, version: lib.latest_version, state: new Uint8Array(published.bytes), manifest: published.manifest as unknown as Prisma.InputJsonValue, notes: dto.notes ?? null, published_by_membership_id: ctx.membership_id } });
            await this.audit.record(ctx, 'board.library_published', { resource_type: 'board_library', resource_id: library.id, metadata: { board_id: boardId, version: lib.latest_version, assets: published.manifest.assets.length } }, tx);
            return lib.latest_version;
        });
        const subscribers = await this.prisma.boardLibrarySubscription.findMany({ where: { library_id: library.id }, select: { board_id: true } });
        for (const s of subscribers) void this.docs.notifyBoardChanged(s.board_id, 'libraries');
        this.events.publish(ctx, { event_key: 'boards.library.published', module: M, entity_type: E, entity_id: boardId, payload: { library_id: library.id, name, version, assets: published.manifest.assets.length } });
        if (subscribers.length) {
            const owners = await this.prisma.board.findMany({ where: { id: { in: subscribers.map((s) => s.board_id) }, deleted_at: null }, select: { owner_membership_id: true } });
            const recipients = [...new Set(owners.map((o) => o.owner_membership_id).filter((m): m is string => !!m && m !== ctx.membership_id))];
            if (recipients.length) {
                void this.notifications.notify(ctx, {
                    recipient_membership_ids: recipients, event_key: 'boards.library.updated', module: M, title: `Library update available: ${name}`, body: dto.notes ?? `Version ${version}`,
                    link: boardLink(boardId), entity_type: E, entity_id: boardId, entity_label: name, audience_reason: 'watcher',
                }).catch(() => undefined);
            }
        }
        void this.docs.notifyBoardChanged(boardId, 'libraries');
        return { library_id: library.id, version, assets: published.manifest.assets };
    }

    async archiveLibrary(ctx: OrgContext, libraryId: string, archived: boolean) {
        this.requireKey(ctx, LIBRARIES_PERM, 'Managing libraries needs boards.libraries.manage');
        const lib = await this.prisma.boardLibrary.findFirst({ where: { id: libraryId, organization_id: ctx.organization_id } });
        if (!lib) throw new NotFoundException({ message: 'Library not found', code: 'board_library_not_found' });
        const { caps } = await this.access.get(ctx, lib.board_id);
        this.access.assert(caps, 'can_edit', 'Managing a library needs the Editor role on its board');
        await this.prisma.$transaction(async (tx) => {
            await tx.boardLibrary.update({ where: { id: libraryId }, data: { archived_at: archived ? new Date() : null } });
            await this.audit.record(ctx, archived ? 'board.library_archived' : 'board.library_restored', { resource_type: 'board_library', resource_id: libraryId, metadata: { board_id: lib.board_id } }, tx);
        });
        return { ok: true };
    }

    private async libraryFor(ctx: OrgContext, libraryId: string) {
        const lib = await this.prisma.boardLibrary.findFirst({ where: { id: libraryId, organization_id: ctx.organization_id, archived_at: null, ...(await this.libraryScope(ctx)) }, include: { board: { select: { deleted_at: true } } } });
        if (!lib || lib.board.deleted_at || lib.latest_version < 1) throw new NotFoundException({ message: 'Library not found', code: 'board_library_not_found' });
        return lib;
    }

    private async versionOf(libraryId: string, version: number) {
        const v = await this.prisma.boardLibraryVersion.findUnique({ where: { library_id_version: { library_id: libraryId, version } } });
        if (!v) throw new NotFoundException({ message: 'Library version not found', code: 'board_library_version_not_found' });
        return v;
    }

    /** Use a library on a board (Editor). Subscribing pins the latest version. */
    async subscribe(ctx: OrgContext, boardId: string, libraryId: string, on: boolean) {
        const { caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Adding a library needs the Editor role');
        const lib = await this.libraryFor(ctx, libraryId);
        if (lib.board_id === boardId) throw new BadRequestException({ message: 'A board cannot use its own library', code: 'board_library_self' });
        await this.prisma.$transaction(async (tx) => {
            if (on) await tx.boardLibrarySubscription.upsert({ where: { library_id_board_id: { library_id: libraryId, board_id: boardId } }, create: { library_id: libraryId, board_id: boardId, accepted_version: lib.latest_version, created_by_membership_id: ctx.membership_id }, update: {} });
            else await tx.boardLibrarySubscription.deleteMany({ where: { library_id: libraryId, board_id: boardId } });
            await this.audit.record(ctx, on ? 'board.library_subscribed' : 'board.library_unsubscribed', { resource_type: 'board', resource_id: boardId, metadata: { library_id: libraryId } }, tx);
        });
        void this.docs.notifyBoardChanged(boardId, 'libraries');
        return { ok: true };
    }

    /** Insert library components (as instances), styles or variables into a subscribed board. */
    async insert(ctx: OrgContext, boardId: string, libraryId: string, dto: LibraryInsertDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Inserting from a library needs the Editor role');
        const lib = await this.libraryFor(ctx, libraryId);
        const sub = await this.prisma.boardLibrarySubscription.findUnique({ where: { library_id_board_id: { library_id: libraryId, board_id: boardId } } });
        if (!sub) throw new BadRequestException({ message: 'Add the library to this board first', code: 'board_library_not_subscribed' });
        const v = await this.versionOf(libraryId, sub.accepted_version || lib.latest_version);
        try {
            const result = await this.docs.edit(ctx, board, caps, (s) => this.libraries.insertIn(s, v.state, dto.asset_keys, { pageId: dto.page_key, x: dto.x, y: dto.y }));
            await this.audit.record(ctx, 'board.library_inserted', { resource_type: 'board', resource_id: boardId, metadata: { library_id: libraryId, version: v.version, asset_keys: dto.asset_keys } });
            return result;
        } catch (e) {
            const err = e as Error & { code?: string };
            if (err.code?.startsWith('board_')) throw new BadRequestException({ message: err.message, code: err.code });
            throw e;
        }
    }

    /** "Updates available" review: what changed between the accepted version and the latest. */
    async updates(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        const subs = await this.prisma.boardLibrarySubscription.findMany({ where: { board_id: boardId }, include: { library: true } });
        const out = [];
        for (const s of subs) {
            if (s.library.archived_at || s.accepted_version >= s.library.latest_version) continue;
            const [prev, next] = await Promise.all([
                this.prisma.boardLibraryVersion.findUnique({ where: { library_id_version: { library_id: s.library_id, version: s.accepted_version } }, select: { manifest: true } }),
                this.prisma.boardLibraryVersion.findUnique({ where: { library_id_version: { library_id: s.library_id, version: s.library.latest_version } }, select: { manifest: true, notes: true, created_at: true } }),
            ]);
            if (!next) continue;
            out.push({
                library_id: s.library_id, name: s.library.name, from_version: s.accepted_version, to_version: s.library.latest_version, notes: next.notes, published_at: next.created_at,
                changes: this.libraries.diff((prev?.manifest as unknown as LibraryManifestJson) ?? null, next.manifest as unknown as LibraryManifestJson),
            });
        }
        return out;
    }

    /** Accept the latest version (all assets, or some); instances update in place and keep their overrides. */
    async acceptUpdate(ctx: OrgContext, boardId: string, libraryId: string, dto: LibraryUpdateDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Accepting library updates needs the Editor role');
        const lib = await this.libraryFor(ctx, libraryId);
        const sub = await this.prisma.boardLibrarySubscription.findUnique({ where: { library_id_board_id: { library_id: libraryId, board_id: boardId } } });
        if (!sub) throw new BadRequestException({ message: 'This board does not use that library', code: 'board_library_not_subscribed' });
        const v = await this.versionOf(libraryId, lib.latest_version);
        const result = await this.docs.edit(ctx, board, caps, (s) => this.libraries.updateIn(s, v.state, dto.asset_keys));
        const complete = !dto.asset_keys?.length || result.behind.length === 0;
        await this.prisma.$transaction(async (tx) => {
            if (complete) await tx.boardLibrarySubscription.update({ where: { id: sub.id }, data: { accepted_version: lib.latest_version } });
            await this.audit.record(ctx, 'board.library_update_accepted', { resource_type: 'board', resource_id: boardId, metadata: { library_id: libraryId, version: lib.latest_version, ...result } }, tx);
        });
        void this.docs.notifyBoardChanged(boardId, 'libraries');
        return { ...result, accepted_version: complete ? lib.latest_version : sub.accepted_version };
    }

    // ------------------------------------------------------------------ Voting

    private async closeExpired(boardId: string) {
        await this.prisma.boardVoteSession.updateMany({ where: { board_id: boardId, status: 'OPEN', ends_at: { lte: new Date() } }, data: { status: 'CLOSED', closed_at: new Date() } });
    }

    async listVotes(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        await this.closeExpired(boardId);
        const sessions = await this.prisma.boardVoteSession.findMany({ where: { board_id: boardId }, orderBy: { created_at: 'desc' }, take: 20, include: { votes: true } });
        const members = await membersById(this.prisma, sessions.flatMap((s) => (s.anonymous ? [s.started_by_membership_id] : [s.started_by_membership_id, ...s.votes.map((v) => v.membership_id)])));
        return sessions.map((s) => {
            const totals = new Map<string, { count: number; voters: { membership_id: string; name: string; count: number }[] }>();
            for (const v of s.votes) {
                const t = totals.get(v.node_id) ?? { count: 0, voters: [] };
                t.count += v.count;
                if (!s.anonymous) t.voters.push({ membership_id: v.membership_id, name: memberName(members.get(v.membership_id)), count: v.count });
                totals.set(v.node_id, t);
            }
            const mine = s.votes.filter((v) => v.membership_id === ctx.membership_id);
            return {
                id: s.id, title: s.title, page_key: s.page_key, votes_per_person: s.votes_per_person, anonymous: s.anonymous, status: s.status, ends_at: s.ends_at, closed_at: s.closed_at, created_at: s.created_at,
                started_by: s.started_by_membership_id ? { membership_id: s.started_by_membership_id, name: memberName(members.get(s.started_by_membership_id)) } : null,
                // While a vote is open, counts stay hidden so people vote independently; results show when it closes.
                results: s.status === 'CLOSED' ? [...totals.entries()].map(([node_id, t]) => ({ node_id, ...t })).sort((a, b) => b.count - a.count) : [],
                voters: new Set(s.votes.map((v) => v.membership_id)).size,
                my_votes: mine.map((v) => ({ node_id: v.node_id, count: v.count })),
                my_remaining: s.votes_per_person - mine.reduce((n, v) => n + v.count, 0),
            };
        });
    }

    async startVote(ctx: OrgContext, boardId: string, dto: StartVoteDto) {
        const { caps } = await this.access.get(ctx, boardId);
        this.facilitator(caps);
        await this.closeExpired(boardId);
        const open = await this.prisma.boardVoteSession.findFirst({ where: { board_id: boardId, status: 'OPEN' } });
        if (open) throw new ConflictException({ message: 'A vote is already running on this board', code: 'board_vote_open' });
        const row = await this.prisma.$transaction(async (tx) => {
            const s = await tx.boardVoteSession.create({ data: { board_id: boardId, title: dto.title, page_key: dto.page_key ?? null, votes_per_person: dto.votes_per_person, anonymous: dto.anonymous, ends_at: dto.duration_s ? new Date(Date.now() + dto.duration_s * 1000) : null, started_by_membership_id: ctx.membership_id } });
            await this.audit.record(ctx, 'board.vote_started', { resource_type: 'board', resource_id: boardId, metadata: { session_id: s.id, votes_per_person: s.votes_per_person, anonymous: s.anonymous } }, tx);
            return s;
        });
        void this.docs.notifyBoardChanged(boardId, 'votes');
        return { id: row.id };
    }

    async cast(ctx: OrgContext, boardId: string, sessionId: string, dto: CastVoteDto) {
        this.requireKey(ctx, BOARD_PERMS.comment, 'Voting needs boards.comments.create');
        const { caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_comment', 'Voting needs the Commenter role or higher');
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Only members can vote', code: 'board_vote_members_only' });
        await this.closeExpired(boardId);
        const session = await this.prisma.boardVoteSession.findFirst({ where: { id: sessionId, board_id: boardId } });
        if (!session) throw new NotFoundException({ message: 'Vote not found', code: 'board_vote_not_found' });
        if (session.status !== 'OPEN') throw new ConflictException({ message: 'This vote has ended', code: 'board_vote_closed' });
        await this.prisma.$transaction(async (tx) => {
            const mine = await tx.boardVote.findMany({ where: { session_id: sessionId, membership_id: ctx.membership_id! } });
            const used = mine.reduce((n, v) => n + v.count, 0);
            const current = mine.find((v) => v.node_id === dto.node_id);
            if (dto.delta > 0 && used >= session.votes_per_person) throw new ConflictException({ message: `You have used all ${session.votes_per_person} votes`, code: 'board_vote_none_left' });
            if (dto.delta < 0) {
                if (!current) return;
                if (current.count <= 1) await tx.boardVote.delete({ where: { id: current.id } });
                else await tx.boardVote.update({ where: { id: current.id }, data: { count: { decrement: 1 } } });
            } else if (current) await tx.boardVote.update({ where: { id: current.id }, data: { count: { increment: 1 } } });
            else await tx.boardVote.create({ data: { session_id: sessionId, node_id: dto.node_id, membership_id: ctx.membership_id! } });
        });
        void this.docs.notifyBoardChanged(boardId, 'votes');
        return { ok: true };
    }

    async closeVote(ctx: OrgContext, boardId: string, sessionId: string) {
        const { caps } = await this.access.get(ctx, boardId);
        this.facilitator(caps);
        const session = await this.prisma.boardVoteSession.findFirst({ where: { id: sessionId, board_id: boardId } });
        if (!session) throw new NotFoundException({ message: 'Vote not found', code: 'board_vote_not_found' });
        await this.prisma.$transaction(async (tx) => {
            await tx.boardVoteSession.update({ where: { id: sessionId }, data: { status: 'CLOSED', closed_at: new Date() } });
            await this.audit.record(ctx, 'board.vote_closed', { resource_type: 'board', resource_id: boardId, metadata: { session_id: sessionId } }, tx);
        });
        void this.docs.notifyBoardChanged(boardId, 'votes');
        return { ok: true };
    }

    // ------------------------------------------------------------------ Facilitation

    state(board: Pick<Board, 'facilitation'>): FacilitationState {
        return { ...EMPTY_FACILITATION, ...((board.facilitation as Partial<FacilitationState> | null) ?? {}) };
    }

    async getFacilitation(ctx: OrgContext, boardId: string) {
        const { board, caps } = await this.access.get(ctx, boardId);
        const s = this.state(board);
        return { ...s, can_facilitate: roleRank(caps.role) >= roleRank('EDITOR'), server_time: new Date().toISOString() };
    }

    async setFacilitation(ctx: OrgContext, boardId: string, dto: FacilitationDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.facilitator(caps);
        const s = this.state(board);
        const now = Date.now();
        const left = () => (s.timer?.paused_left_s ?? (s.timer?.ends_at ? Math.max(0, Math.round((Date.parse(s.timer.ends_at) - now) / 1000)) : 0));
        if (dto.timer) {
            const t = dto.timer;
            if (t.action === 'start') s.timer = { ends_at: new Date(now + t.duration_s * 1000).toISOString(), duration_s: t.duration_s, paused_left_s: null, started_by: ctx.membership_id };
            else if (t.action === 'stop') s.timer = null;
            else if (s.timer && t.action === 'pause' && s.timer.paused_left_s === null) s.timer = { ...s.timer, paused_left_s: left(), ends_at: null };
            else if (s.timer && t.action === 'resume' && s.timer.paused_left_s !== null) s.timer = { ...s.timer, ends_at: new Date(now + s.timer.paused_left_s * 1000).toISOString(), paused_left_s: null };
            else if (s.timer && t.action === 'add') {
                const next = Math.max(0, left() + t.seconds);
                s.timer = s.timer.paused_left_s !== null ? { ...s.timer, paused_left_s: next, duration_s: s.timer.duration_s + t.seconds } : { ...s.timer, ends_at: new Date(now + next * 1000).toISOString(), duration_s: s.timer.duration_s + t.seconds };
            }
        }
        if (dto.spotlight !== undefined) {
            const name = dto.spotlight ? memberName((await membersById(this.prisma, [ctx.membership_id])).get(ctx.membership_id ?? '')) : null;
            s.spotlight = dto.spotlight ? { membership_id: ctx.membership_id, peer_id: dto.spotlight.peer_id ?? null, name, started_at: new Date().toISOString() } : null;
        }
        if (dto.private_mode !== undefined) s.private_mode = dto.private_mode;
        if (dto.hide_cursors !== undefined) s.hide_cursors = dto.hide_cursors;
        const lockChanged = dto.locked !== undefined && dto.locked !== s.locked;
        if (dto.locked !== undefined) { s.locked = dto.locked; s.locked_by = dto.locked ? ctx.membership_id : null; }
        await this.prisma.$transaction(async (tx) => {
            await tx.board.update({ where: { id: boardId }, data: { facilitation: s as unknown as Prisma.InputJsonValue } });
            await this.audit.record(ctx, 'board.facilitation_changed', { resource_type: 'board', resource_id: boardId, metadata: { changes: Object.keys(dto) } }, tx);
        });
        void this.docs.notifyBoardChanged(boardId, 'facilitation');
        // A lock changes who can edit: open tabs re-join with their new role.
        if (lockChanged) void this.docs.notifyBoardChanged(boardId, 'access');
        return { ...s, can_facilitate: true, server_time: new Date().toISOString() };
    }
}
