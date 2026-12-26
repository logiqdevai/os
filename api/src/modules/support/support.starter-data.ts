import { Injectable, OnModuleInit } from '@nestjs/common';
import { KnowledgeVisibility, ModuleKey } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { SupportSetupService } from './common/support-setup.service';

/** Starter help-center categories (/support/knowledge). */
const STARTER_KNOWLEDGE_CATEGORIES: { name: string; description: string; visibility: KnowledgeVisibility }[] = [
    { name: 'Getting started', description: 'First steps and how working with us goes.', visibility: KnowledgeVisibility.PUBLIC },
    { name: 'Account & billing', description: 'Invoices, payments and your account.', visibility: KnowledgeVisibility.CUSTOMERS },
    { name: 'Websites & hosting', description: 'Domains, hosting, email and updates.', visibility: KnowledgeVisibility.CUSTOMERS },
    { name: 'Troubleshooting', description: 'Common problems and how to fix them.', visibility: KnowledgeVisibility.PUBLIC },
    { name: 'Internal playbooks', description: 'How the team handles requests (staff only).', visibility: KnowledgeVisibility.INTERNAL },
];

/** Module 13 starter data: ticket statuses, the default shared inbox and SLA policy, help-center categories. */
@Injectable()
export class SupportStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly setup: SupportSetupService,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'support.setup',
                module: ModuleKey.SUPPORT,
                description: 'Ticket statuses, default inbox and SLA policy',
                seed: async ({ organization_id }) => { await this.setup.ensureDefaults(organization_id); },
            },
            {
                key: 'support.knowledge_categories',
                module: ModuleKey.SUPPORT,
                description: 'Help-center categories',
                seed: async ({ organization_id }) => {
                    await this.prisma.knowledgeCategory.createMany({
                        data: STARTER_KNOWLEDGE_CATEGORIES.map((c, i) => ({ organization_id, name: c.name, slug: slugify(c.name), description: c.description, visibility: c.visibility, sort_order: i })),
                        skipDuplicates: true,
                    });
                },
            },
        ]);
    }
}
