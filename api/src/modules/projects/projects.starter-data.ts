import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { ProjectSettingsService } from './services/project-settings.service';

/** Module 05 starter data: project statuses and project types. */
@Injectable()
export class ProjectsStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly settings: ProjectSettingsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'projects.settings',
                module: ModuleKey.PROJECTS,
                description: 'Project statuses and project types',
                seed: async ({ organization_id }) => { await this.settings.ensureDefaults(organization_id); },
            },
        ]);
    }
}
