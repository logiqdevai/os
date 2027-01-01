import type { Prisma } from 'generated/prisma';
import type { DEFAULT_PIPELINES } from './crm.constants';

/** Slug of a default option from its name (no Nest imports: prisma/seed.ts loads this file too). */
export const defaultSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Create input of one default pipeline with its stages (02 §8, §37). Used by CrmDefaultsService and prisma/seed.ts. */
export function defaultPipelineInput(def: (typeof DEFAULT_PIPELINES)[number], organization_id: string, currency: string): Prisma.CrmPipelineUncheckedCreateInput {
    return {
        organization_id,
        name: def.name,
        slug: def.slug,
        description: def.description,
        is_default: !!def.is_default,
        currency,
        stages: {
            create: def.stages.map((s, i) => ({
                name: s.name,
                slug: defaultSlug(s.name),
                sort_order: i,
                probability: s.probability,
                forecast_category: s.forecast_category,
                is_won: !!s.is_won,
                is_lost: !!s.is_lost,
                color: s.color,
                stale_after_days: s.is_won || s.is_lost ? null : 21,
            })),
        },
    };
}
