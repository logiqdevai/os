import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ActivityUndoRegistry, archiveUndoHandler } from '@/shared/activity-undo/activity-undo.registry';
import { TasksService } from './services/tasks.service';

/** Tasks undoable activity (14 §7): archived task → restore. */
@Injectable()
export class TasksActivityUndo implements OnModuleInit {
    constructor(
        private readonly registry: ActivityUndoRegistry,
        private readonly prisma: PrismaService,
        private readonly tasks: TasksService,
    ) { }

    onModuleInit() {
        this.registry.register(
            archiveUndoHandler({
                event_key: 'tasks.task.archived',
                restored_key: 'tasks.task.restored',
                permission: 'tasks.tasks.archive',
                archivedIds: async (ctx, ids) =>
                    (await this.prisma.task.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, archived_at: { not: null } }, select: { id: true } })).map((r) => r.id),
                restore: (ctx, id) => this.tasks.archive(ctx, id, true),
            }),
        );
    }
}
