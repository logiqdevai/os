import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { BoardsAccessService } from './services/boards-access.service';
import { purgeTrashedBoard } from './utils/boards.utils';

/**
 * Boards in the Boards trash (shared/trash, 21 §4). Deleting a board moves it to the trash; it stays restorable for the
 * Boards trash period, then the daily clean-up deletes it permanently. Members see and restore the boards they own;
 * admins (boards.boards.manage_all) and Boards trash managers (boards.trash.manage) see every trashed board.
 */
@Injectable()
export class BoardsTrash implements OnModuleInit {
    constructor(private readonly registry: TrashRegistry, private readonly access: BoardsAccessService) { }

    onModuleInit() {
        this.registry.register({
            type: 'board', module: ModuleKey.BOARDS, entity_type: RecordEntityType.BOARD, event_prefix: 'boards.board', label: 'Board', plural: 'Boards',
            permissions: ['boards.boards.delete', 'boards.boards.manage_all'],
            delegate: (db) => db.board,
            select: { title: true, kind: true },
            display: (r) => ({ title: r.title, subtitle: r.kind ? String(r.kind).toLowerCase() : null }),
            search: ['title'],
            scope: (ctx) => (this.access.isAdmin(ctx) ? {} : ctx.membership_id ? { owner_membership_id: ctx.membership_id } : null),
            purge: (_ctx, row, db) => purgeTrashedBoard(db, { id: row.id, organization_id: row.organization_id }),
            route: (id) => `/boards/${id}`,
        });
    }
}
