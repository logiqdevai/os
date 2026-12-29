import { Injectable, NotFoundException } from '@nestjs/common';
import { BoardVersionKind, ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { BoardsAccessService } from './boards-access.service';
import { BoardDocumentService } from './board-document.service';
import { HeadlessBoardEngine } from '../engine/headless-board-engine';
import { CreateVersionDto } from '../dto/boards.dto';
import { membersById } from '../utils/boards.utils';

const M = ModuleKey.BOARDS;
const E = RecordEntityType.BOARD;

/** 21 §13 — version history: automatic checkpoints (90 days), named versions, read-only preview, restore. */
@Injectable()
export class BoardVersionsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly docs: BoardDocumentService,
        private readonly engine: HeadlessBoardEngine,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    async list(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        const rows = await this.prisma.boardVersion.findMany({
            where: { board_id: boardId, OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }] },
            orderBy: { created_at: 'desc' }, take: 200,
            select: { id: true, kind: true, name: true, description: true, byte_size: true, created_at: true, expires_at: true, created_by_membership_id: true, created_by_service_account_id: true, restored_from_version_id: true },
        });
        const members = await membersById(this.prisma, rows.map((r) => r.created_by_membership_id));
        return rows.map((r) => ({ ...r, created_by: r.created_by_membership_id ? members.get(r.created_by_membership_id) ?? null : null }));
    }

    async create(ctx: OrgContext, boardId: string, dto: CreateVersionDto) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Naming a version needs the Editor role');
        const state = await this.docs.loadState(boardId);
        const version = await this.prisma.$transaction(async (tx) => {
            const row = await tx.boardVersion.create({
                data: { board_id: boardId, kind: BoardVersionKind.NAMED, name: dto.name, description: dto.description ?? null, data: Buffer.from(state), byte_size: state.length, created_by_membership_id: ctx.membership_id, created_by_service_account_id: ctx.service_account_id },
                select: { id: true, kind: true, name: true, description: true, created_at: true },
            });
            await this.audit.record(ctx, 'board.version_created', { resource_type: 'board', resource_id: boardId, metadata: { version_id: row.id, name: dto.name } }, tx);
            return row;
        });
        this.events.publish(ctx, { event_key: 'boards.board.version_created', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, version_id: version.id, name: dto.name } });
        void this.docs.notifyVersions(boardId);
        return version;
    }

    private async version(boardId: string, versionId: string) {
        const v = await this.prisma.boardVersion.findFirst({ where: { id: versionId, board_id: boardId } });
        if (!v) throw new NotFoundException({ message: 'Version not found', code: 'board_version_not_found' });
        return v;
    }

    /** Read-only preview of a version: its outline and the first page as SVG. */
    async preview(ctx: OrgContext, boardId: string, versionId: string, page?: string) {
        await this.access.get(ctx, boardId);
        const v = await this.version(boardId, versionId);
        const state = new Uint8Array(v.data);
        const desc = await this.engine.describe(state);
        const svg = await this.engine.exportSvg(state, { page: page ?? desc.pages[0]?.id }).catch(() => null);
        return { id: v.id, name: v.name, kind: v.kind, created_at: v.created_at, pages: desc.pages, outline: desc.outline, svg };
    }

    /** Restore = the old state becomes the document again; the current state is kept as a version first (history is never rewritten). */
    async restore(ctx: OrgContext, boardId: string, versionId: string) {
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Restoring a version needs the Editor role');
        const v = await this.version(boardId, versionId);
        const current = await this.docs.loadState(boardId);
        await this.prisma.boardVersion.create({
            data: { board_id: boardId, kind: BoardVersionKind.RESTORE, name: `Before restoring ${v.name ?? v.created_at.toISOString()}`, data: Buffer.from(current), byte_size: current.length, created_by_membership_id: ctx.membership_id, created_by_service_account_id: ctx.service_account_id, restored_from_version_id: v.id },
        });
        await this.docs.replaceDocument(board, new Uint8Array(v.data));
        await this.audit.record(ctx, 'board.version_restored', { resource_type: 'board', resource_id: boardId, metadata: { version_id: v.id, name: v.name } });
        this.events.publish(ctx, { event_key: 'boards.board.version_restored', module: M, entity_type: E, entity_id: boardId, payload: { title: board.title, version_id: v.id }, activity: { summary: `restored a version of the board ${board.title}`, entity_label: board.title } });
        void this.docs.notifyVersions(boardId);
        return { restored: v.id };
    }
}
