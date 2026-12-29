import { Injectable, NotFoundException } from '@nestjs/common';
import { RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { BoardsAccessService } from './boards-access.service';
import { CreateLinkDto } from '../dto/boards.dto';

/**
 * 21 §16 — links between a board (or a node on it) and records of other modules (project, task, deal, ticket, doc page…).
 * The record side only sees boards the caller can open.
 */
@Injectable()
export class BoardLinksService {
    constructor(private readonly prisma: PrismaService, private readonly access: BoardsAccessService, private readonly audit: AuditService) { }

    async list(ctx: OrgContext, boardId: string) {
        await this.access.get(ctx, boardId);
        return this.prisma.boardRecordLink.findMany({ where: { board_id: boardId }, orderBy: { created_at: 'desc' } });
    }

    async create(ctx: OrgContext, boardId: string, dto: CreateLinkDto) {
        const { caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Linking records needs the Editor role');
        const row = await this.prisma.boardRecordLink.create({ data: { board_id: boardId, entity_type: dto.entity_type, entity_id: dto.entity_id, node_id: dto.node_id ?? null, label: dto.label ?? null, created_by_membership_id: ctx.membership_id } });
        await this.audit.record(ctx, 'board.record_linked', { resource_type: 'board', resource_id: boardId, metadata: { entity_type: dto.entity_type, entity_id: dto.entity_id, node_id: dto.node_id ?? null } });
        return row;
    }

    async remove(ctx: OrgContext, boardId: string, linkId: string) {
        const { caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Unlinking records needs the Editor role');
        const link = await this.prisma.boardRecordLink.findFirst({ where: { id: linkId, board_id: boardId } });
        if (!link) throw new NotFoundException({ message: 'Link not found', code: 'board_link_not_found' });
        await this.prisma.boardRecordLink.delete({ where: { id: linkId } });
        await this.audit.record(ctx, 'board.record_unlinked', { resource_type: 'board', resource_id: boardId, metadata: { entity_type: link.entity_type, entity_id: link.entity_id } });
        return { id: linkId, deleted: true };
    }

    /** Boards linked to a record that the caller can open (record pages show these). */
    async forRecord(ctx: OrgContext, entityType: RecordEntityType, entityId: string) {
        const p = await this.access.principals(ctx);
        const links = await this.prisma.boardRecordLink.findMany({
            where: { entity_type: entityType, entity_id: entityId, board: this.access.readableWhere(ctx, p) },
            include: { board: { select: { id: true, title: true, kind: true, last_edited_at: true } } },
            orderBy: { created_at: 'desc' }, take: 100,
        });
        return links.map((l) => ({ id: l.id, node_id: l.node_id, label: l.label, board: l.board }));
    }
}
