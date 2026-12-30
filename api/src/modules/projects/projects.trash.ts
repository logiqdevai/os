import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { ProjectsService } from './services/projects.service';
import { projectScopeWhere } from './utils/projects.utils';

/**
 * Projects in the Projects trash (shared/trash). Deleting a project moves it to the trash, with its tasks unless the
 * caller kept them (see ProjectsService.remove); a restore brings those tasks back. The daily clean-up (or "Delete
 * forever") deletes the project like the old delete did: its trashed tasks, then the project (milestones, RAID items,
 * governance … cascade; time entries, invoices and other records that point at it lose the project).
 */
@Injectable()
export class ProjectsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly projects: ProjectsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'project', module: ModuleKey.PROJECTS, entity_type: RecordEntityType.PROJECT, event_prefix: 'projects.project', label: 'Project', plural: 'Projects',
            permissions: ['projects.projects.delete'],
            delegate: (db) => db.project,
            select: { name: true, code: true, company: { select: { name: true } } },
            display: (r) => ({ title: r.name, subtitle: [r.code, r.company?.name].filter(Boolean).join(' · ') || null }),
            search: ['name', 'code'],
            scope: (ctx) => projectScopeWhere(ctx, 'projects.projects.delete'),
            route: (id) => `/projects/${id}`,
            custom: { restore: (ctx, id) => this.projects.restoreFromTrash(ctx, id) },
            purge: (ctx, row, db) => this.projects.purgeFromTrash(ctx, row, db),
        });
    }
}
