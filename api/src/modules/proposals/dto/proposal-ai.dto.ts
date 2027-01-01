import { z } from 'zod';
import { ProposalSectionType } from 'generated/prisma';

export const AiGenerateProposalSchema = z.object({
    /** CRM deal to read (defaults to the proposal's deal). */
    deal_id: z.string().uuid().optional().describe("CRM deal to read. Defaults to the proposal's deal."),
    /** Free notes from the user (meeting notes, requirements). Sent to the organization's AI provider. */
    notes: z.string().max(20_000).optional().describe("Your notes, such as meeting notes or requirements. Sent to the organization's AI provider."),
    /** Include the deal's non-private CRM notes and recent activities. */
    include_crm_notes: z.boolean().optional().default(true).describe("Include the deal's non-private CRM notes and recent activities (default `true`)."),
    /** Section types to draft (any number; large requests are drafted in several AI calls and merged). */
    sections: z.array(z.nativeEnum(ProposalSectionType)).max(Object.values(ProposalSectionType).length * 2).optional().meta({ description: 'Section types to draft. Defaults to executive summary, scope, deliverables, timeline, assumptions and exclusions.', example: ['EXECUTIVE_SUMMARY', 'SCOPE'] }),
    include_line_items: z.boolean().optional().default(true).describe('Also draft priced line items (default `true`).'),
    tone: z.enum(['professional', 'friendly', 'concise', 'formal']).optional().default('professional').describe('Writing tone (default `professional`).'),
    language: z.string().max(10).optional().meta({ description: "Language to write in. Defaults to the proposal's language.", example: 'en' }),
});

export type AiGenerateProposalDto = z.infer<typeof AiGenerateProposalSchema>;

export const DraftSectionSchema = z.object({
    type: z.nativeEnum(ProposalSectionType),
    title: z.string().min(1).max(200),
    body: z.string().max(20_000),
});

export const DraftLineSchema = z.object({
    name: z.string().min(1).max(300),
    description: z.string().max(2000).nullish(),
    quantity: z.number().min(0).max(1_000_000),
    unit: z.string().max(30).nullish(),
    unit_price: z.number().min(0).max(100_000_000),
    is_optional: z.boolean().optional(),
    is_recurring: z.boolean().optional(),
    billing_frequency: z.enum(['monthly', 'quarterly', 'annual']).nullish(),
});

export const AiApplyProposalSchema = z.object({
    version_id: z.string().uuid().describe('Draft version to write into.'),
    run_id: z.string().uuid().describe('`run_id` returned by the generate call.'),
    /** append: add the drafted sections/lines after the existing ones; replace: replace sections and/or lines. */
    mode: z.enum(['append', 'replace']).default('append').describe('`append` (default) adds after the existing content; `replace` replaces the sections and/or line items you send.'),
    sections: z.array(DraftSectionSchema).max(100).default([]).describe('Reviewed draft sections to apply.'),
    line_items: z.array(DraftLineSchema).max(50).default([]).describe('Reviewed draft line items to apply.'),
});

export type AiApplyProposalDto = z.infer<typeof AiApplyProposalSchema>;
