import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { TasksService } from './services/tasks.service';
import { DEFAULT_TASK_KEY, taskIdentifier } from './utils/task-number.utils';
import { SearchRow } from '@/shared/search/interfaces/search.interface';

const ident = (r: SearchRow) => taskIdentifier({ number: r.number, team: r.team });

/** `WEB-12` → task key and number (a bare `12` matches the number in any team). */
function parseIdentifier(q: string): { key: string | null; number: number } | null {
    const m = /^(?:([a-z][a-z0-9]{0,9})-)?(\d{1,9})$/i.exec(q.trim());
    return m ? { key: m[1]?.toUpperCase() ?? null, number: Number(m[2]) } : null;
}

/** Tasks in the global search (shared/search): title, description and the identifier (WEB-12). Same scope as the task list. */
@Injectable()
export class TasksSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly tasks: TasksService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'task', module: ModuleKey.TASKS, label: 'Task', plural: 'Tasks', permissions: ['tasks.tasks.read'], weight: 2,
            delegate: (db) => db.task,
            where: { deleted_at: null, is_template: false },
            fields: ['title', 'description'],
            match: (q) => {
                const id = parseIdentifier(q);
                if (!id) return [];
                if (!id.key) return [{ number: id.number }];
                return [{ number: id.number, ...(id.key === DEFAULT_TASK_KEY ? { OR: [{ team_id: null }, { team: { task_key: id.key } }] } : { team: { task_key: id.key } }) }];
            },
            is_exact: (r, q) => ident(r).toLowerCase() === q.trim().toLowerCase(),
            select: { title: true, description: true, number: true, completed_at: true, team: { select: { task_key: true } }, project: { select: { name: true } }, status: { select: { name: true } } },
            display: (r) => ({ title: r.title, subtitle: [ident(r), r.status?.name, r.project?.name].filter(Boolean).join(' · ') }),
            snippet_fields: ['description'],
            scope: (ctx) => this.tasks.scopeWhere(ctx, 'tasks.tasks.read') as Record<string, unknown>,
            route: (r) => `/tasks/${ident(r)}`,
        });
    }
}
