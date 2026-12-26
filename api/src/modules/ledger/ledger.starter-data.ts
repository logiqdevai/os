import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { LedgerConfigService } from './services/ledger-config.service';

/** Module 10 starter data: income / expense category tree and payment methods. */
@Injectable()
export class LedgerStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly config: LedgerConfigService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'ledger.categories',
                module: ModuleKey.INCOME_EXPENSE,
                description: 'Income and expense categories and payment methods',
                seed: async ({ organization_id }) => { await this.config.ensureDefaults(organization_id); },
            },
        ]);
    }
}
