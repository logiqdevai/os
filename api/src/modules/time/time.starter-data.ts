import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { TimeAccessService } from './common/time-access.service';

/** Module 18 starter data: time activity types. */
@Injectable()
export class TimeStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly access: TimeAccessService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'time.activity_types',
                module: ModuleKey.TIME_TRACKING,
                description: 'Time activity types',
                seed: async ({ organization_id }) => { await this.access.ensureActivityTypes(organization_id); },
            },
        ]);
    }
}
