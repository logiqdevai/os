import { Injectable, OnModuleInit } from '@nestjs/common';
import { ContractRenewalType, ModuleKey } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { slugify } from '@/modules/auth/services/organization-setup.service';

/** Starter contract types (/contracts/library) common for an agency. */
const STARTER_CONTRACT_TYPES: { name: string; description: string; renewal: ContractRenewalType; notice_days?: number }[] = [
    { name: 'Master services agreement', description: 'Framework terms for an ongoing client relationship; projects are added as statements of work.', renewal: ContractRenewalType.MANUAL, notice_days: 30 },
    { name: 'Statement of work', description: 'Scope, deliverables, timeline and price of one project.', renewal: ContractRenewalType.NONE },
    { name: 'Retainer agreement', description: 'Monthly hours or services billed on a recurring basis.', renewal: ContractRenewalType.AUTOMATIC, notice_days: 30 },
    { name: 'Maintenance & support', description: 'Hosting, updates and support after launch.', renewal: ContractRenewalType.AUTOMATIC, notice_days: 30 },
    { name: 'Non-disclosure agreement', description: 'Confidentiality between the agency and a client or partner.', renewal: ContractRenewalType.NONE },
    { name: 'Subcontractor agreement', description: 'Work delivered by a freelancer or partner agency.', renewal: ContractRenewalType.NONE },
];

/** Module 04 starter data: contract types. */
@Injectable()
export class ContractsStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'contracts.types',
                module: ModuleKey.CONTRACTS,
                description: 'Contract types',
                seed: async ({ organization_id }) => {
                    await this.prisma.contractType.createMany({
                        data: STARTER_CONTRACT_TYPES.map((t, i) => ({
                            organization_id, name: t.name, slug: slugify(t.name), description: t.description,
                            default_renewal_type: t.renewal, default_notice_days: t.notice_days ?? null, sort_order: i,
                        })),
                        skipDuplicates: true,
                    });
                },
            },
        ]);
    }
}
