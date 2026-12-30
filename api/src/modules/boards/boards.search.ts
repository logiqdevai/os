import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { BoardsAccessService } from './services/boards-access.service';

/** Boards in the global search (shared/search): title and description of boards the caller can open (board sharing rules). */
@Injectable()
export class BoardsSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly access: BoardsAccessService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'board', module: ModuleKey.BOARDS, label: 'Board', plural: 'Boards', permissions: ['boards.boards.read'],
            delegate: (db) => db.board,
            where: { deleted_at: null, is_template: false },
            fields: ['title', 'description'],
            select: { title: true, description: true, kind: true },
            display: (r) => ({ title: r.title || 'Untitled board', subtitle: r.kind ? String(r.kind).charAt(0) + String(r.kind).slice(1).toLowerCase().replace(/_/g, ' ') : null }),
            snippet_fields: ['description'],
            scope: async (ctx) => this.access.readableWhere(ctx, await this.access.principals(ctx)) as Record<string, unknown>,
            route: (r) => `/boards/${r.id}`,
        });
    }
}
