import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { ProjectSettingsService } from './services/project-settings.service';

/** Starter project tags (shared Tag model limited to PROJECT, managed at /projects/settings). Names must not clash with other modules' starter tags. */
const STARTER_PROJECT_TAGS: { name: string; color: string }[] = [
    { name: 'Website', color: 'info' },
    { name: 'Web app', color: 'violet' },
    { name: 'Mobile app', color: 'violet' },
    { name: 'E-commerce', color: 'success' },
    { name: 'Branding', color: 'warning' },
    { name: 'SEO & marketing', color: 'success' },
    { name: 'Maintenance', color: 'neutral' },
    { name: 'Retainer', color: 'info' },
    { name: 'Fixed price', color: 'neutral' },
    { name: 'Internal', color: 'neutral' },
];

/** Module 05 starter data: project statuses, project types and project tags. */
@Injectable()
export class ProjectsStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly settings: ProjectSettingsService,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'projects.settings',
                module: ModuleKey.PROJECTS,
                description: 'Project statuses and project types',
                seed: async ({ organization_id }) => { await this.settings.ensureDefaults(organization_id); },
            },
            {
                key: 'projects.tags',
                module: ModuleKey.PROJECTS,
                description: 'Project tags',
                seed: async ({ organization_id }) => {
                    await this.prisma.tag.createMany({
                        data: STARTER_PROJECT_TAGS.map((t) => ({ organization_id, name: t.name, slug: slugify(t.name), color: t.color, entity_types: [RecordEntityType.PROJECT] })),
                        skipDuplicates: true,
                    });
                },
            },
        ]);
    }
}
