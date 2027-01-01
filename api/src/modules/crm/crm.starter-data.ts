import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { CrmDefaultsService } from './common/crm-defaults.service';

/** Starter CRM tags (/crm/settings?tab=tags), limited to CRM records. Names must not clash with other modules' starter tags (slug is org-unique). */
const STARTER_CRM_TAGS: { name: string; color: string }[] = [
    { name: 'Hot lead', color: 'danger' },
    { name: 'VIP', color: 'violet' },
    { name: 'Referral', color: 'success' },
    { name: 'Partner', color: 'info' },
    { name: 'Returning client', color: 'success' },
    { name: 'Upsell opportunity', color: 'warning' },
    { name: 'At risk', color: 'danger' },
    { name: 'Decision maker', color: 'info' },
    { name: 'Newsletter', color: 'neutral' },
    { name: 'Cold', color: 'neutral' },
];
const CRM_TAG_TYPES = [RecordEntityType.CRM_COMPANY, RecordEntityType.CRM_CONTACT, RecordEntityType.CRM_LEAD, RecordEntityType.CRM_DEAL];

/** Module 02 starter data: sales pipelines, deal types, lead sources and statuses, lifecycle stages, loss reasons, CRM tags. */
@Injectable()
export class CrmStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly defaults: CrmDefaultsService,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'crm.settings',
                module: ModuleKey.CRM,
                description: 'Sales pipelines, deal types, lead sources, lead statuses, lifecycle stages and loss reasons',
                seed: async ({ organization_id }) => { await this.defaults.ensure(organization_id); },
            },
            {
                key: 'crm.tags',
                module: ModuleKey.CRM,
                description: 'CRM tags',
                seed: async ({ organization_id }) => {
                    await this.prisma.tag.createMany({
                        data: STARTER_CRM_TAGS.map((t) => ({ organization_id, name: t.name, slug: slugify(t.name), color: t.color, entity_types: CRM_TAG_TYPES })),
                        skipDuplicates: true,
                    });
                },
            },
        ]);
    }
}
