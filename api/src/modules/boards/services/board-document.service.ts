import { BadRequestException, ForbiddenException, Injectable, Logger, OnModuleDestroy, PayloadTooLargeException } from '@nestjs/common';
import { Board, BoardVersionKind, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RealtimeService, RoomEntry } from '@/core/realtime/realtime.service';
import { channelColumn, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { BoardSession, ENGINE_VERSION, HeadlessBoardEngine } from '../engine/headless-board-engine';
import { BoardCapabilities } from './boards-access.service';
import { BoardSettingsService } from './board-settings.service';

/** Room messages (namespaces) of @open-pencil/collab the relay understands (21 §9). */
export const ROOM_NS = {
    yjsUpdate: 'yjs-update',
    syncStep1: 'sync-step1',
    syncReply: 'sync-reply',
    awareness: 'awareness',
    versions: 'versions',
    comments: 'comments',
} as const;

/** The relay's own peer id in the room protocol. */
export const SERVER_PEER = 'server';

/** Collaboration state outside the document (21 §5, §7): open tabs refetch just that part. */
export type BoardCollabPart = 'reviews' | 'frames' | 'votes' | 'facilitation' | 'libraries';

export const boardTopic = (boardId: string) => `boards.board:${boardId}`;
export const boardRoom = (boardId: string) => `boards.room:${boardId}`;

/** Largest single update accepted from a client (21 §24: size-limited per message). */
const MAX_UPDATE_BYTES = 4 * 1024 * 1024;
/** Compact into a snapshot after this many appended updates. */
const COMPACT_AFTER = 200;
/** Automatic checkpoint at most this often while people edit (21 §13). */
const CHECKPOINT_EVERY_MS = 10 * 60_000;
/** Derived data (pages, search entries, preview) is refreshed this long after the last edit. */
const INDEX_DEBOUNCE_MS = 4_000;
/** Cached merged states are dropped after this long without use. */
const CACHE_TTL_MS = 5 * 60_000;

interface CachedState {
    state: Uint8Array;
    upto: bigint;
    snapshotId: string | null;
    touched: number;
}

export interface RoomMessage {
    ns: string;
    /** base64 */
    data: string;
    /** Target peer (connection id); omitted = everyone in the room. */
    to?: string;
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const fromB64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));

/**
 * 21 §9 — a board's live document: storage (append-only updates + compacted snapshots), the room relay over the
 * shared realtime layer, server-side edits through the headless engine, checkpoints and the derived index.
 *
 * The server is authoritative: every client update passes through `relay()`, which checks the connection's board
 * role, validates the update, appends it and only then broadcasts it to the room.
 */
/** One browser tab in a board room (presence shown to the others). */
export interface RoomTab { peer_id: string; name: string | null; color: string | null }
const tabsOf = (entry: RoomEntry | null | undefined): RoomTab[] => (entry?.meta?.tabs as RoomTab[] | undefined) ?? [];

@Injectable()
export class BoardDocumentService implements OnModuleDestroy {
    private readonly logger = new Logger(BoardDocumentService.name);
    private readonly cache = new Map<string, CachedState>();
    private readonly locks = new Map<string, Promise<unknown>>();
    private readonly indexTimers = new Map<string, NodeJS.Timeout>();
    private readonly sweeper: NodeJS.Timeout;

    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: RealtimeService,
        private readonly engine: HeadlessBoardEngine,
        private readonly settings: BoardSettingsService,
    ) {
        this.sweeper = setInterval(() => {
            const now = Date.now();
            for (const [id, c] of this.cache) if (now - c.touched > CACHE_TTL_MS) this.cache.delete(id);
        }, 60_000);
        this.sweeper.unref?.();
    }

    onModuleDestroy() {
        clearInterval(this.sweeper);
        for (const t of this.indexTimers.values()) clearTimeout(t);
    }

    /** Serialize work per board on this instance (compaction, server edits). */
    private async withLock<T>(boardId: string, fn: () => Promise<T>): Promise<T> {
        const prev = this.locks.get(boardId) ?? Promise.resolve();
        const next = prev.catch(() => undefined).then(fn);
        this.locks.set(boardId, next);
        try {
            return await next;
        } finally {
            if (this.locks.get(boardId) === next) this.locks.delete(boardId);
        }
    }

    // --- Storage -------------------------------------------------------------------------------------------------

    /** Current full state: latest snapshot + every later update (cached; only new updates are read). */
    async loadState(boardId: string): Promise<Uint8Array> {
        const cached = this.cache.get(boardId);
        const snapshot = await this.prisma.boardSnapshot.findFirst({ where: { board_id: boardId }, orderBy: { created_at: 'desc' }, select: { id: true, upto_update_id: true } });
        if (cached && cached.snapshotId === (snapshot?.id ?? null)) {
            const fresh = await this.prisma.boardDocumentUpdate.findMany({ where: { board_id: boardId, id: { gt: cached.upto } }, orderBy: { id: 'asc' }, select: { id: true, data: true } });
            if (fresh.length) {
                cached.state = this.engine.merge([cached.state, ...fresh.map((u) => new Uint8Array(u.data))]);
                cached.upto = fresh[fresh.length - 1].id;
            }
            cached.touched = Date.now();
            return cached.state;
        }
        const snapData = snapshot ? await this.prisma.boardSnapshot.findUnique({ where: { id: snapshot.id }, select: { data: true } }) : null;
        const after = snapshot?.upto_update_id ?? BigInt(0);
        const updates = await this.prisma.boardDocumentUpdate.findMany({ where: { board_id: boardId, id: { gt: after } }, orderBy: { id: 'asc' }, select: { id: true, data: true } });
        const parts = [snapData ? new Uint8Array(snapData.data) : this.engine.emptyState(), ...updates.map((u) => new Uint8Array(u.data))];
        const state = this.engine.merge(parts);
        this.cache.set(boardId, { state, upto: updates.length ? updates[updates.length - 1].id : after, snapshotId: snapshot?.id ?? null, touched: Date.now() });
        return state;
    }

    /** Replace the whole document (create, template, import, restore): a new snapshot, older data dropped. */
    async writeInitialState(boardId: string, state: Uint8Array, tx?: Prisma.TransactionClient) {
        const client = tx ?? this.prisma;
        await client.boardSnapshot.create({ data: { board_id: boardId, data: Buffer.from(state), byte_size: state.length, upto_update_id: BigInt(0) } });
        await client.board.update({ where: { id: boardId }, data: { document_bytes: state.length, engine_version: ENGINE_VERSION, pending_updates: 0 } });
        this.cache.delete(boardId);
    }

    /** Append one update (already authorized and validated) and bump board bookkeeping. */
    private async append(ctx: OrgContext, board: Pick<Board, 'id' | 'organization_id'>, update: Uint8Array) {
        const row = await this.prisma.boardDocumentUpdate.create({
            data: {
                board_id: board.id, data: Buffer.from(update),
                actor_membership_id: ctx.membership_id, actor_service_account_id: ctx.service_account_id, actor_api_key_id: ctx.api_key_id,
                channel: channelColumn(ctx.channel),
            },
            select: { id: true },
        });
        const now = new Date();
        const updated = await this.prisma.board.update({
            where: { id: board.id },
            data: { pending_updates: { increment: 1 }, last_edited_at: now, last_edited_by_membership_id: ctx.membership_id ?? undefined },
            select: { pending_updates: true, last_checkpoint_at: true },
        });
        if (updated.pending_updates >= COMPACT_AFTER) setImmediate(() => void this.compact(board.id).catch((e: Error) => this.logger.warn(`compact ${board.id}: ${e.message}`)));
        if (!updated.last_checkpoint_at || now.getTime() - updated.last_checkpoint_at.getTime() > CHECKPOINT_EVERY_MS) {
            setImmediate(() => void this.checkpoint(ctx, board.id).catch((e: Error) => this.logger.warn(`checkpoint ${board.id}: ${e.message}`)));
        }
        this.scheduleIndex(board.id);
        return row.id;
    }

    /** Merge snapshot + updates into a new snapshot; delete what it covers. */
    async compact(boardId: string) {
        await this.withLock(`compact:${boardId}`, async () => {
            const last = await this.prisma.boardDocumentUpdate.findFirst({ where: { board_id: boardId }, orderBy: { id: 'desc' }, select: { id: true } });
            if (!last) return;
            this.cache.delete(boardId);
            const state = await this.loadState(boardId);
            const cached = this.cache.get(boardId);
            const upto = cached?.upto ?? last.id;
            await this.prisma.$transaction([
                this.prisma.boardSnapshot.create({ data: { board_id: boardId, data: Buffer.from(state), byte_size: state.length, upto_update_id: upto } }),
                this.prisma.boardDocumentUpdate.deleteMany({ where: { board_id: boardId, id: { lte: upto } } }),
                this.prisma.board.update({ where: { id: boardId }, data: { document_bytes: state.length, pending_updates: 0 } }),
            ]);
            // Keep the three latest snapshots (older ones are covered).
            const old = await this.prisma.boardSnapshot.findMany({ where: { board_id: boardId }, orderBy: { created_at: 'desc' }, skip: 3, select: { id: true } });
            if (old.length) await this.prisma.boardSnapshot.deleteMany({ where: { id: { in: old.map((s) => s.id) } } });
            this.cache.delete(boardId);
        });
    }

    /** AUTO version of the current state (21 §13), kept for the organization's retention period. */
    async checkpoint(ctx: OrgContext | null, boardId: string) {
        const board = await this.prisma.board.findUnique({ where: { id: boardId }, select: { organization_id: true, last_checkpoint_at: true, last_edited_at: true } });
        if (!board) return;
        if (board.last_checkpoint_at && board.last_edited_at && board.last_checkpoint_at >= board.last_edited_at) return;
        const settings = await this.prisma.boardSettings.findUnique({ where: { organization_id: board.organization_id }, select: { checkpoint_retention_days: true } });
        const days = settings?.checkpoint_retention_days ?? 90;
        const state = await this.loadState(boardId);
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.boardVersion.create({
                data: {
                    board_id: boardId, kind: BoardVersionKind.AUTO, data: Buffer.from(state), byte_size: state.length,
                    created_by_membership_id: ctx?.membership_id ?? null, created_by_service_account_id: ctx?.service_account_id ?? null,
                    expires_at: new Date(now.getTime() + days * 86_400_000),
                },
            }),
            this.prisma.board.update({ where: { id: boardId }, data: { last_checkpoint_at: now } }),
        ]);
        void this.notifyVersions(boardId);
    }

    // --- Derived index -------------------------------------------------------------------------------------------

    scheduleIndex(boardId: string, delay = INDEX_DEBOUNCE_MS) {
        clearTimeout(this.indexTimers.get(boardId));
        const t = setTimeout(() => {
            this.indexTimers.delete(boardId);
            void this.reindex(boardId).catch((e: Error) => this.logger.warn(`reindex ${boardId}: ${e.message}`));
        }, delay);
        t.unref?.();
        this.indexTimers.set(boardId, t);
    }

    /** Pages mirror, search entries and the list preview (21 §9: lists and search never parse CRDT data). */
    async reindex(boardId: string) {
        const state = await this.loadState(boardId);
        const desc = await this.engine.describe(state);
        let preview: string | null = null;
        try {
            const svg = await this.engine.exportSvg(state, { page: desc.pages[0]?.id });
            preview = svg.length <= 200_000 ? svg : null;
        } catch {
            preview = null;
        }
        await this.prisma.$transaction(async (tx) => {
            const keys = desc.pages.map((p) => p.id);
            await tx.boardPage.deleteMany({ where: { board_id: boardId, page_key: { notIn: keys } } });
            for (const p of desc.pages) {
                await tx.boardPage.upsert({ where: { board_id_page_key: { board_id: boardId, page_key: p.id } }, create: { board_id: boardId, page_key: p.id, name: p.name, sort_order: p.index }, update: { name: p.name, sort_order: p.index } });
            }
            await tx.boardSearchEntry.deleteMany({ where: { board_id: boardId } });
            if (desc.entries.length) await tx.boardSearchEntry.createMany({ data: desc.entries.slice(0, 5000).map((e) => ({ board_id: boardId, ...e })), skipDuplicates: true });
            await tx.board.update({ where: { id: boardId }, data: { preview_svg: preview } });
        });
    }

    // --- Room relay ----------------------------------------------------------------------------------------------

    /**
     * A tab joins the board's room. Tabs of one browser share the SSE connection, so the room holds one entry per
     * connection with the list of its tabs (`meta.tabs`); presence is per tab (`peer` = the tab's peer id).
     */
    async join(ctx: OrgContext, board: Board, caps: BoardCapabilities, connectionId: string, tab: RoomTab) {
        if (!(await this.realtime.ownsConnection(ctx, connectionId))) throw new BadRequestException({ message: 'Unknown live connection', code: 'realtime_connection_invalid' });
        this.realtime.subscribeConnection(connectionId, [boardTopic(board.id)]);
        const members = await this.realtime.roomMembers(boardRoom(board.id));
        const mine = members.find((e) => e.connection_id === connectionId);
        const tabs = [...tabsOf(mine).filter((t) => t.peer_id !== tab.peer_id), tab];
        // Live editor limit (organization Boards settings `max_editors_per_board`): people beyond it join read-only.
        // One person counts once, whatever the number of their tabs and connections.
        const { max_editors_per_board: maxEditors } = await this.settings.get(ctx);
        const person = (e: Pick<RoomEntry, 'membership_id' | 'connection_id'>) => e.membership_id || e.connection_id;
        const me = person({ membership_id: ctx.membership_id ?? '', connection_id: connectionId });
        const editingOthers = new Set(members.filter((e) => e.meta?.can_edit === true && person(e) !== me).map(person));
        const alreadyEditing = members.some((e) => e.meta?.can_edit === true && person(e) === me);
        const editorLimitReached = caps.can_edit && !alreadyEditing && editingOthers.size >= maxEditors;
        const canEdit = caps.can_edit && !editorLimitReached;
        await this.realtime.roomJoin(boardRoom(board.id), connectionId, ctx.membership_id ?? '', { tabs, role: caps.role, can_edit: canEdit });
        void this.realtime.toTopic(boardTopic(board.id), 'boards.room.peer', { board_id: board.id, peer: tab.peer_id, joined: true, member: { membership_id: ctx.membership_id, ...tab } }, { replay: false });
        void this.prisma.boardView.upsert({
            where: { board_id_membership_id: { board_id: board.id, membership_id: ctx.membership_id ?? '' } },
            create: { board_id: board.id, membership_id: ctx.membership_id ?? '' },
            update: { view_count: { increment: 1 }, last_viewed_at: new Date() },
        }).catch(() => undefined);
        const state = await this.loadState(board.id);
        const peers = members.flatMap((e) => (e.connection_id === connectionId ? tabs : tabsOf(e))
            .filter((t) => t.peer_id !== tab.peer_id)
            .map((t) => ({ peer: t.peer_id, peer_id: t.peer_id, membership_id: e.membership_id, name: t.name, color: t.color })));
        return {
            role: caps.role, can_edit: canEdit, can_comment: caps.can_comment,
            /** True when the board already has `max_editors` people editing live: this tab is read-only until one leaves and it joins again. */
            editor_limit_reached: editorLimitReached,
            max_editors: maxEditors,
            epoch: board.document_epoch,
            /** The server's state vector: a reconnecting tab sends what the server is missing (offline edits). */
            state_vector: b64(this.engine.stateVector(state)),
            peers,
        };
    }

    ownsConnection(ctx: OrgContext, connectionId: string) {
        return this.realtime.ownsConnection(ctx, connectionId);
    }

    /** A tab leaves; the connection leaves the room (and the board topic) with its last tab. */
    async leave(boardId: string, connectionId: string, peerId?: string) {
        const room = boardRoom(boardId);
        const mine = (await this.realtime.roomMembers(room)).find((e) => e.connection_id === connectionId);
        if (!mine) return;
        const rest = peerId ? tabsOf(mine).filter((t) => t.peer_id !== peerId) : [];
        if (rest.length) {
            await this.realtime.roomJoin(room, connectionId, mine.membership_id, { ...(mine.meta ?? {}), tabs: rest });
            void this.realtime.toTopic(boardTopic(boardId), 'boards.room.peer', { board_id: boardId, peer: peerId, joined: false }, { replay: false });
            return;
        }
        this.realtime.unsubscribeConnection(connectionId, [boardTopic(boardId)]);
        const entry = await this.realtime.roomLeave(room, connectionId);
        if (entry) await this.afterLeave(boardId, entry);
    }

    /** A connection left (explicitly or by disconnect): its tabs leave; checkpoint + compact when the room is empty. */
    async afterLeave(boardId: string, entry: RoomEntry) {
        for (const t of tabsOf(entry)) void this.realtime.toTopic(boardTopic(boardId), 'boards.room.peer', { board_id: boardId, peer: t.peer_id, joined: false }, { replay: false });
        const left = await this.realtime.roomMembers(boardRoom(boardId));
        if (left.length === 0) {
            await this.checkpoint(null, boardId).catch(() => undefined);
            const board = await this.prisma.board.findUnique({ where: { id: boardId }, select: { pending_updates: true } });
            if (board && board.pending_updates > 0) await this.compact(boardId).catch(() => undefined);
        }
    }

    /**
     * Messages one tab sends to the room (batched). sync-step1 is answered by the server from storage (returned in the
     * response); yjs-update is authorized, validated, stored and broadcast; awareness is forwarded live.
     */
    async relay(ctx: OrgContext, board: Board, caps: BoardCapabilities, connectionId: string, messages: RoomMessage[], peerId?: string) {
        const from = peerId ?? connectionId;
        const replies: { ns: string; data: string; from: string }[] = [];
        let joinedAsEditor: boolean | null = null;
        for (const m of messages) {
            if (m.ns === ROOM_NS.syncStep1) {
                const state = await this.loadState(board.id);
                const reply = await this.engine.syncReply(state, fromB64(m.data));
                replies.push({ ns: ROOM_NS.syncReply, data: b64(reply), from: SERVER_PEER });
            } else if (m.ns === ROOM_NS.yjsUpdate) {
                if (!caps.can_edit) throw new ForbiddenException({ message: 'Your board role cannot edit content', code: 'board_read_only', role: caps.role });
                // Edits come only from a connection that joined the room as an editor (the live editor limit).
                joinedAsEditor ??= (await this.realtime.roomEntry(boardRoom(board.id), connectionId))?.meta?.can_edit === true;
                if (!joinedAsEditor) throw new ForbiddenException({ message: 'Join the board as an editor first: it may have reached its limit of live editors', code: 'board_editor_limit' });
                const update = fromB64(m.data);
                if (update.length > MAX_UPDATE_BYTES) throw new PayloadTooLargeException({ message: 'Update too large', code: 'board_update_too_large' });
                if (!this.engine.isValidUpdate(update)) throw new BadRequestException({ message: 'Malformed board update', code: 'board_update_invalid' });
                await this.append(ctx, board, update);
                await this.realtime.toTopic(boardTopic(board.id), 'boards.room.message', { board_id: board.id, from, ns: ROOM_NS.yjsUpdate, data: m.data }, { replay: false });
            } else if (m.ns === ROOM_NS.awareness) {
                if (m.data.length > 64 * 1024) continue;
                // Peers are tabs (not connections): a targeted message goes to the room with `to`, the other tabs skip it.
                const payload = { board_id: board.id, from, ns: ROOM_NS.awareness, data: m.data, to: m.to && m.to !== SERVER_PEER ? m.to : null };
                await this.realtime.toTopic(boardTopic(board.id), 'boards.room.message', payload, { replay: false });
            }
            // Other namespaces (agent previews, uploads) are not used by this host.
        }
        return { replies };
    }

    /** Tell the room's open tabs that the version list changed. */
    async notifyVersions(boardId: string) {
        await this.realtime.toTopic(boardTopic(boardId), 'boards.room.message', { board_id: boardId, from: SERVER_PEER, ns: ROOM_NS.versions, data: '' }, { replay: false });
    }

    async notifyComments(boardId: string, threadId: string) {
        await this.realtime.toTopic(boardTopic(boardId), 'boards.room.message', { board_id: boardId, from: SERVER_PEER, ns: ROOM_NS.comments, data: Buffer.from(threadId).toString('base64') }, { replay: false });
    }

    /** Board metadata / access changed: open tabs refetch (and leave when they lost access). */
    async notifyBoardChanged(boardId: string, kind: 'metadata' | 'access' | 'deleted' | 'reload' | BoardCollabPart) {
        await this.realtime.toTopic(boardTopic(boardId), 'boards.board.changed', { board_id: boardId, kind }, { replay: false });
    }

    // --- Server-side edits ---------------------------------------------------------------------------------------

    /**
     * Run edits in the headless engine against the current state; the produced update is stored and broadcast live
     * (members see REST / MCP / automation edits immediately, 21 §9).
     */
    async edit<T>(ctx: OrgContext, board: Board, caps: BoardCapabilities, work: (s: BoardSession) => Promise<T> | T, opts: { userName?: string } = {}): Promise<T> {
        if (!caps.can_edit) throw new ForbiddenException({ message: 'Your board role cannot edit content', code: 'board_read_only', role: caps.role });
        return this.withLock(`edit:${board.id}`, async () => {
            const state = await this.loadState(board.id);
            let result: T;
            let update: Uint8Array | null;
            try {
                ({ result, update } = await this.engine.session(state, work, opts));
            } catch (error) {
                throw new BadRequestException({ message: (error as Error).message, code: 'board_edit_failed' });
            }
            if (update && update.length > 0) {
                await this.append(ctx, board, update);
                await this.realtime.toTopic(boardTopic(board.id), 'boards.room.message', { board_id: board.id, from: SERVER_PEER, ns: ROOM_NS.yjsUpdate, data: b64(update) }, { replay: false });
            }
            return result;
        });
    }

    /**
     * Edits produced outside the engine session (the isolated script worker, 21 §8 / §28): `produce` gets the current
     * state under the board's edit lock and returns a Yjs update, which is validated, stored and broadcast like `edit`.
     */
    async applyExternal<T>(ctx: OrgContext, board: Board, caps: BoardCapabilities, produce: (state: Uint8Array) => Promise<{ update: Uint8Array | null; result: T }>): Promise<T> {
        if (!caps.can_edit) throw new ForbiddenException({ message: 'Your board role cannot edit content', code: 'board_read_only', role: caps.role });
        return this.withLock(`edit:${board.id}`, async () => {
            const { update, result } = await produce(await this.loadState(board.id));
            if (update && update.length > 0) {
                if (update.length > MAX_UPDATE_BYTES * 4 || !this.engine.isValidUpdate(update)) throw new BadRequestException({ message: 'The change is too large or malformed', code: 'board_update_invalid' });
                await this.append(ctx, board, update);
                await this.realtime.toTopic(boardTopic(board.id), 'boards.room.message', { board_id: board.id, from: SERVER_PEER, ns: ROOM_NS.yjsUpdate, data: b64(update) }, { replay: false });
            }
            return result;
        });
    }

    /** Read-only session on the current state. */
    async read<T>(boardId: string, work: (s: BoardSession) => Promise<T> | T): Promise<T> {
        const state = await this.loadState(boardId);
        try {
            const { result } = await this.engine.session(state, work);
            return result;
        } catch (error) {
            throw new BadRequestException({ message: (error as Error).message, code: 'board_read_failed' });
        }
    }

    /**
     * Replace the live document with `state` (version restore, 21 §13). A Yjs document cannot go back in time, so the
     * board's document epoch moves on: the stored state is replaced, and every open (or later reconnecting) tab with an
     * older epoch reloads instead of merging its copy back in. History is kept: the restore itself is a new version.
     */
    async replaceDocument(board: Board, state: Uint8Array) {
        await this.withLock(`edit:${board.id}`, async () => {
            await this.prisma.$transaction(async (tx) => {
                await tx.boardDocumentUpdate.deleteMany({ where: { board_id: board.id } });
                await tx.boardSnapshot.deleteMany({ where: { board_id: board.id } });
                await this.writeInitialState(board.id, state, tx);
                await tx.board.update({ where: { id: board.id }, data: { document_epoch: { increment: 1 }, last_edited_at: new Date() } });
            });
            this.cache.delete(board.id);
        });
        await this.realtime.toTopic(boardTopic(board.id), 'boards.board.changed', { board_id: board.id, kind: 'reload' }, { replay: false });
        this.scheduleIndex(board.id, 500);
    }
}
