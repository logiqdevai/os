import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, SkillCategory } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataRegistry } from '@/shared/starter-data/starter-data.registry';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { LeaveConfigService } from './leave/leave-config.service';

/** Starter skills catalog (/people/skills) for a digital agency; the organization edits or deletes them freely. */
const STARTER_SKILLS: { name: string; category: SkillCategory }[] = [
    { name: 'TypeScript', category: SkillCategory.PROGRAMMING_LANGUAGE },
    { name: 'JavaScript', category: SkillCategory.PROGRAMMING_LANGUAGE },
    { name: 'Python', category: SkillCategory.PROGRAMMING_LANGUAGE },
    { name: 'PHP', category: SkillCategory.PROGRAMMING_LANGUAGE },
    { name: 'SQL', category: SkillCategory.PROGRAMMING_LANGUAGE },
    { name: 'React', category: SkillCategory.FRAMEWORK },
    { name: 'Next.js', category: SkillCategory.FRAMEWORK },
    { name: 'Node.js', category: SkillCategory.FRAMEWORK },
    { name: 'Laravel', category: SkillCategory.FRAMEWORK },
    { name: 'React Native', category: SkillCategory.FRAMEWORK },
    { name: 'AWS', category: SkillCategory.PLATFORM },
    { name: 'WordPress', category: SkillCategory.PLATFORM },
    { name: 'Shopify', category: SkillCategory.PLATFORM },
    { name: 'Figma', category: SkillCategory.TOOL },
    { name: 'Git', category: SkillCategory.TOOL },
    { name: 'UI design', category: SkillCategory.TECHNICAL },
    { name: 'UX research', category: SkillCategory.TECHNICAL },
    { name: 'DevOps', category: SkillCategory.TECHNICAL },
    { name: 'QA testing', category: SkillCategory.TECHNICAL },
    { name: 'SEO', category: SkillCategory.DOMAIN },
    { name: 'Copywriting', category: SkillCategory.DOMAIN },
    { name: 'Digital marketing', category: SkillCategory.DOMAIN },
    { name: 'Project management', category: SkillCategory.SOFT_SKILL },
    { name: 'Communication', category: SkillCategory.SOFT_SKILL },
    { name: 'Client management', category: SkillCategory.SOFT_SKILL },
];

/** Module 09 starter data: skills catalog and leave types. */
@Injectable()
export class PeopleStarterData implements OnModuleInit {
    constructor(
        private readonly registry: StarterDataRegistry,
        private readonly prisma: PrismaService,
        private readonly leaveConfig: LeaveConfigService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                key: 'people.skills',
                module: ModuleKey.EMPLOYEES,
                description: 'Skills catalog',
                seed: async ({ organization_id }) => {
                    await this.prisma.skill.createMany({
                        data: STARTER_SKILLS.map((s) => ({ organization_id, name: s.name, slug: slugify(s.name), category: s.category })),
                        skipDuplicates: true,
                    });
                },
            },
            {
                key: 'people.leave_types',
                module: ModuleKey.EMPLOYEES,
                description: 'Leave types (vacation, sick, ...)',
                seed: async ({ organization_id }) => { await this.leaveConfig.ensureDefaults(organization_id); },
            },
        ]);
    }
}
