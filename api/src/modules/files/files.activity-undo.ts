import { Injectable, OnModuleInit } from '@nestjs/common';
import { DocumentStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ActivityUndoRegistry, archiveUndoHandler } from '@/shared/activity-undo/activity-undo.registry';
import { DocumentsService } from './services/documents.service';

/** Files undoable activity (14 §7): archived document → unarchive (while it is still archived and not in the trash). */
@Injectable()
export class FilesActivityUndo implements OnModuleInit {
    constructor(
        private readonly registry: ActivityUndoRegistry,
        private readonly prisma: PrismaService,
        private readonly documents: DocumentsService,
    ) { }

    onModuleInit() {
        this.registry.register(
            archiveUndoHandler({
                event_key: 'documents.document.archived',
                restored_key: 'documents.document.unarchived',
                permission: 'documents.documents.archive',
                archivedIds: async (ctx, ids) =>
                    (await this.prisma.document.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, status: DocumentStatus.ARCHIVED, deleted_at: null }, select: { id: true } })).map((r) => r.id),
                restore: (ctx, id) => this.documents.unarchive(ctx, id),
            }),
        );
    }
}
