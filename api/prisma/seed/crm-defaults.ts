/**
 * CRM defaults for existing organizations (02 §8, §37). New organizations get them from CrmDefaultsService on first CRM
 * use; this adds a default pipeline that is missing by slug (e.g. one added to DEFAULT_PIPELINES later) and the default
 * deal types (when the organization has none) to every organization that already has pipelines. Idempotent.
 */
import type { PrismaClient } from '../../src/generated/prisma';
import { DEFAULT_DEAL_TYPES, DEFAULT_PIPELINES } from '../../src/modules/crm/common/crm.constants';
import { defaultPipelineInput, defaultSlug } from '../../src/modules/crm/common/crm-default-pipelines';

export async function seedCrmDefaultPipelines(prisma: PrismaClient) {
    const orgs = await prisma.organization.findMany({
        where: { deleted_at: null, crm_pipelines: { some: {} } },
        select: { id: true, default_currency: true, crm_pipelines: { select: { slug: true } }, _count: { select: { crm_deal_types: true } } },
    });
    let added = 0;
    let typed = 0;
    for (const org of orgs) {
        const have = new Set(org.crm_pipelines.map((p) => p.slug));
        for (const def of DEFAULT_PIPELINES) {
            if (have.has(def.slug)) continue;
            await prisma.crmPipeline.create({ data: { ...defaultPipelineInput(def, org.id, org.default_currency), is_default: false } });
            added++;
        }
        if (!org._count.crm_deal_types) {
            await prisma.crmDealType.createMany({
                skipDuplicates: true,
                data: DEFAULT_DEAL_TYPES.map((t, i) => ({ organization_id: org.id, name: t.name, slug: defaultSlug(t.name), sort_order: i, is_default: !!t.is_default })),
            });
            typed++;
        }
    }
    console.log(`crm defaults: ${added} pipelines added, deal types added to ${typed} of ${orgs.length} organizations`);
}
