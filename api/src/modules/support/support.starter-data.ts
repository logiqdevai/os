import { Injectable, OnModuleInit } from '@nestjs/common';
import { KnowledgeVisibility, ModuleKey, TicketPriority } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { SupportSetupService } from './common/support-setup.service';

/** Starter ticket categories (/support/settings?tab=categories); ai_hints help the AI classifier pick them. */
const STARTER_TICKET_CATEGORIES: { name: string; description: string; color: string; priority?: TicketPriority; hints: string[] }[] = [
    { name: 'Bug report', description: 'Something does not work as expected.', color: 'danger', priority: TicketPriority.HIGH, hints: ['error', 'broken', 'not working', 'crash', 'bug'] },
    { name: 'Website down', description: 'The site or app is unreachable.', color: 'danger', priority: TicketPriority.URGENT, hints: ['down', 'offline', '500', 'cannot access', 'outage'] },
    { name: 'Change request', description: 'Content, design or functionality changes.', color: 'info', hints: ['change', 'update', 'edit', 'replace', 'add a page'] },
    { name: 'Feature request', description: 'Ideas for something new.', color: 'violet', priority: TicketPriority.LOW, hints: ['feature', 'would be nice', 'suggestion', 'idea'] },
    { name: 'Hosting & domains', description: 'Hosting, DNS, SSL and email accounts.', color: 'warning', hints: ['domain', 'dns', 'ssl', 'hosting', 'email account'] },
    { name: 'Billing', description: 'Invoices, payments and subscriptions.', color: 'success', hints: ['invoice', 'payment', 'refund', 'subscription', 'price'] },
    { name: 'Account & access', description: 'Logins, passwords and permissions.', color: 'neutral', hints: ['login', 'password', 'access', 'account', 'permission'] },
    { name: 'General question', description: 'Anything else.', color: 'neutral', priority: TicketPriority.LOW, hints: ['question', 'how do i', 'help'] },
];

/** Starter help-center categories (/support/knowledge). */
const STARTER_KNOWLEDGE_CATEGORIES: { name: string; description: string; visibility: KnowledgeVisibility }[] = [
    { name: 'Getting started', description: 'First steps and how working with us goes.', visibility: KnowledgeVisibility.PUBLIC },
    { name: 'Account & billing', description: 'Invoices, payments and your account.', visibility: KnowledgeVisibility.CUSTOMERS },
    { name: 'Websites & hosting', description: 'Domains, hosting, email and updates.', visibility: KnowledgeVisibility.CUSTOMERS },
    { name: 'Troubleshooting', description: 'Common problems and how to fix them.', visibility: KnowledgeVisibility.PUBLIC },
    { name: 'Internal playbooks', description: 'How the team handles requests (staff only).', visibility: KnowledgeVisibility.INTERNAL },
];

/** Module 13 starter data: ticket statuses, the default shared inbox and SLA policy, ticket and help-center categories. */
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
                key: 'support.ticket_categories',
                module: ModuleKey.SUPPORT,
                description: 'Ticket categories',
                seed: async ({ organization_id }) => {
                    await this.prisma.ticketCategory.createMany({
                        data: STARTER_TICKET_CATEGORIES.map((c, i) => ({
                            organization_id, name: c.name, slug: slugify(c.name), description: c.description, color: c.color,
                            default_priority: c.priority ?? null, ai_hints: c.hints, sort_order: i,
                        })),
                        skipDuplicates: true,
                    });
                },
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
