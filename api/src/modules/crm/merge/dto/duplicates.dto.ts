import { z } from 'zod';

export const DuplicateEntitySchema = z.enum(['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD']);

export type DupEntity = z.infer<typeof DuplicateEntitySchema>;

export const DuplicatesQuerySchema = z.object({
    entity_type: DuplicateEntitySchema.describe('Record type to check: companies, contacts or leads.'),
    /** Only pairs matched by this key. */
    match: z.string().max(30).optional().describe('Only pairs matched by this key: `email`, `phone`, `name`, and for companies also `domain`, `vat`, `tax_id` or `registration_number`. Defaults to the keys of the duplicate rule.'),
    min_score: z.coerce.number().int().min(1).max(100).optional().describe("Lowest score to return (1–100). Defaults to the rule's minimum score."),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Maximum number of pairs to return (1–200, default 50).'),
});

export type DuplicatesQuery = z.infer<typeof DuplicatesQuerySchema>;

export const DismissSchema = z.object({ entity_type: DuplicateEntitySchema.describe('Record type of the pair.'), record_a_id: z.string().uuid().describe('ID of one record of the pair.'), record_b_id: z.string().uuid().describe('ID of the other record. Order does not matter.') });

export const DuplicateRuleSchema = z.object({
    entity_type: DuplicateEntitySchema.describe('Record type the rule applies to.'),
    match_keys: z.array(z.enum(['email', 'phone', 'domain', 'vat', 'tax_id', 'registration_number', 'name'])).min(1).describe('Fields compared to find duplicates. `email` is exact (case-insensitive), `phone` compares the last 10 digits, `domain` the website or email domain (free-mail domains ignored), `vat` / `tax_id` / `registration_number` normalized IDs, `name` a normalized name. `domain`, `vat`, `tax_id` and `registration_number` apply to companies only.'),
    min_score: z.number().int().min(1).max(100).describe('Lowest score a pair needs to be listed (1–100). Each matching key adds points: email 70, VAT, tax ID or registration number 80, domain, phone or name 50; capped at 100.'),
    auto_check: z.boolean().optional().describe('Whether duplicates are checked automatically when records are created. Default `true`.'),
    enabled: z.boolean().optional().describe('Turns the rule on or off. Default `true`.'),
});

export type DuplicateRuleInput = z.infer<typeof DuplicateRuleSchema>;
