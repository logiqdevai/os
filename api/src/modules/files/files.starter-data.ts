import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { FileSettingsService } from './services/file-settings.service';

/** Module 17 starter data: document categories. */
@Injectable()
export class FilesStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly settings: FileSettingsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'documents.categories',
                module: ModuleKey.DOCUMENTS,
                description: 'Document categories',
                seed: async ({ organization_id }) => { await this.settings.ensureCategories(organization_id); },
            },
        ]);
    }
}
