import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ActivityUndoRegistry, archiveUndoHandler } from '@/shared/activity-undo/activity-undo.registry';
import { ProjectsService } from './services/projects.service';

/** Projects undoable activity (14 §7): archived project → restore. */
@Injectable()
export class ProjectsActivityUndo implements OnModuleInit {
    constructor(
        private readonly registry: ActivityUndoRegistry,
        private readonly prisma: PrismaService,
        private readonly projects: ProjectsService,
    ) { }

    onModuleInit() {
        this.registry.register(
            archiveUndoHandler({
                event_key: 'projects.project.archived',
                restored_key: 'projects.project.restored',
                permission: 'projects.projects.archive',
                archivedIds: async (ctx, ids) =>
                    (await this.prisma.project.findMany({ where: { id: { in: ids }, organization_id: ctx.organization_id, archived_at: { not: null } }, select: { id: true } })).map((r) => r.id),
                restore: (ctx, id) => this.projects.restore(ctx, id),
            }),
        );
    }
}
