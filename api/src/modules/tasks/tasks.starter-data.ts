import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { ensureTaskStatuses, ensureTaskTypes } from './utils/task-defaults.utils';

/** Starter task labels (/tasks/settings?tab=labels). Colors are semantic tokens, so they follow the theme. */
const STARTER_LABELS: { name: string; color: string }[] = [
    { name: 'Frontend', color: 'info' },
    { name: 'Backend', color: 'violet' },
    { name: 'Design', color: 'violet' },
    { name: 'Content', color: 'neutral' },
    { name: 'QA', color: 'success' },
    { name: 'Urgent', color: 'danger' },
    { name: 'Blocked', color: 'danger' },
    { name: 'Needs review', color: 'warning' },
    { name: 'Customer request', color: 'info' },
    { name: 'Tech debt', color: 'warning' },
];

/** Module 06 starter data: the organization-wide workflow, task types and labels. */
@Injectable()
export class TasksStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'tasks.workflow',
                module: ModuleKey.TASKS,
                description: 'Organization-wide task statuses and task types',
                seed: async ({ organization_id }) => {
                    await ensureTaskStatuses(this.prisma, organization_id, null);
                    await ensureTaskTypes(this.prisma, organization_id);
                },
            },
            {
                key: 'tasks.labels',
                module: ModuleKey.TASKS,
                description: 'Task labels',
                seed: async ({ organization_id }) => {
                    await this.prisma.taskLabel.createMany({
                        data: STARTER_LABELS.map((l) => ({ organization_id, name: l.name, slug: slugify(l.name), color: l.color })),
                        skipDuplicates: true,
                    });
                },
            },
        ]);
    }
}
