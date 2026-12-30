import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { TasksService } from './services/tasks.service';
import { taskIdentifier } from './utils/task-number.utils';

/**
 * Tasks in the Tasks trash (shared/trash). Deleting a task moves it to the trash; sub-tasks stay (the old delete never
 * took them along) and keep their parent until the purge. Tasks that went to the trash with their project come back
 * with the project and cannot be restored on their own while it is in the trash. The daily clean-up (or "Delete
 * forever") deletes the task with its repeat rule; comments, checklist, attachments, links and history cascade.
 */
@Injectable()
export class TasksTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly tasks: TasksService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'task', module: ModuleKey.TASKS, entity_type: RecordEntityType.TASK, event_prefix: 'tasks.task', label: 'Task', plural: 'Tasks',
            permissions: ['tasks.tasks.delete'],
            delegate: (db) => db.task,
            select: { title: true, number: true, project_id: true, team: { select: { task_key: true } }, project: { select: { name: true, deleted_at: true } } },
            display: (r) => ({ title: r.title, subtitle: [taskIdentifier({ number: r.number, team: r.team }), r.project?.name].filter(Boolean).join(' · ') }),
            search: ['title'],
            scope: (ctx) => this.tasks.scopeWhere(ctx, 'tasks.tasks.delete'),
            route: (id) => `/tasks/${id}`,
            assertRestorable: (_ctx, row) => {
                if (row.project?.deleted_at) {
                    throw new ConflictException({ message: `Its project ${row.project.name} is in the trash: restore the project first`, code: 'task_project_trashed' });
                }
            },
            custom: { restore: (ctx, id) => this.tasks.restoreFromTrash(ctx, id) },
            purge: (ctx, row, db) => this.tasks.purgeTask(db, ctx.organization_id, row.id),
        });
    }
}
