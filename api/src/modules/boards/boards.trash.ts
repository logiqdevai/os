import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { BoardsAccessService } from './services/boards-access.service';
import { BoardSpacesService } from './services/board-spaces.service';
import { purgeTrashedBoard } from './utils/boards.utils';

/**
 * Boards in the Boards trash (shared/trash, 21 §4). Deleting a board moves it to the trash; it stays restorable for the
 * Boards trash period, then the daily clean-up deletes it permanently. Members see and restore the boards they own;
 * admins (boards.boards.manage_all) and Boards trash managers (boards.trash.manage) see every trashed board.
 *
 * Folders go to the same trash (boards.boards.create, like creating and renaming them). Their boards and sub-folders
 * moved up a level when the folder was trashed, so a restore brings back the empty folder and a permanent delete
 * removes only the folder row.
 */
@Injectable()
export class BoardsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly access: BoardsAccessService,
        private readonly spaces: BoardSpacesService,
    ) { }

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
        this.registry.register({
            type: 'board_folder', module: ModuleKey.BOARDS, event_prefix: 'boards.folder', label: 'Folder', plural: 'Folders',
            permissions: ['boards.boards.create'],
            delegate: (db) => db.boardFolder,
            select: { name: true, parent_id: true, space: { select: { name: true } } },
            display: (r) => ({ title: r.name, subtitle: r.space?.name ?? 'Personal folder' }),
            search: ['name'],
            scope: (ctx) => this.spaces.folderTrashScope(ctx),
            assertRestorable: (_ctx, row) => this.spaces.assertFolderRestorable(row.parent_id),
            purge: async (_ctx, row, db) => { await db.boardFolder.delete({ where: { id: row.id } }); },
        });
    }
}
