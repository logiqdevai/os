import { z } from 'zod';

/**
 * What the model returns. Deliberately loose (no length / count limits): a model that writes one character too many
 * must not fail the whole draft with "response did not match schema". The result is clamped to the draft schemas
 * in ProposalAiService (clampSection / clampLine) before it is returned.
 */
const ModelSectionSchema = z.object({ type: z.string().describe('Section type code from the outline'), title: z.string().nullish(), body: z.string().nullish() });
export type ModelSection = z.infer<typeof ModelSectionSchema>;

/** Numbers sometimes come back as strings ("40", "1,200.50"). */
const looseNumber = z.union([z.number(), z.string()]).nullish();
const looseBool = z.union([z.boolean(), z.string()]).nullish();
/** Assumptions sometimes come back as objects instead of strings. */
const looseText = z.union([z.string(), z.record(z.string(), z.unknown())]);
export type ModelText = z.infer<typeof looseText>;

const ModelLineSchema = z.object({
    name: z.string().nullish(),
    description: z.string().nullish(),
    quantity: looseNumber,
    unit: z.string().nullish(),
    unit_price: looseNumber,
    is_optional: looseBool,
    is_recurring: looseBool,
    billing_frequency: z.string().nullish(),
});
export type ModelLine = z.infer<typeof ModelLineSchema>;

/** First call: its sections plus the line items and assumptions of the whole proposal. */
export const FirstOutputSchema = z.object({
    sections: z.array(ModelSectionSchema).default([]),
    // The model sometimes leaves a list out when it has nothing to add (strict mode is off): default to empty.
    line_items: z.array(ModelLineSchema).default([]),
    assumptions: z.array(looseText).default([]).describe('Facts the model assumed because the sources did not say'),
});

/** Following calls: only their sections (and assumptions they add). */
export const NextOutputSchema = z.object({
    sections: z.array(ModelSectionSchema).default([]),
    assumptions: z.array(looseText).default([]),
});
