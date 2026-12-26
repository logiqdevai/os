import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { CrmDefaultsService } from './common/crm-defaults.service';

/** Module 02 starter data: sales pipeline, lead sources and statuses, lifecycle stages, loss reasons. */
@Injectable()
export class CrmStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly defaults: CrmDefaultsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'crm.settings',
                module: ModuleKey.CRM,
                description: 'Sales pipeline, lead sources, lead statuses, lifecycle stages and loss reasons',
                seed: async ({ organization_id }) => { await this.defaults.ensure(organization_id); },
            },
        ]);
    }
}
