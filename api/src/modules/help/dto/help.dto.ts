import { z } from 'zod';

export const HelpSearchSchema = z.object({
    q: z.string().trim().max(200).optional().describe('Search words, e.g. "invoice a lead" or "reset MFA". Leave empty to list articles.'),
    category: z.string().trim().max(60).optional().describe('Category slug to search in, e.g. "billing", "crm", "admin".'),
    limit: z.coerce.number().int().min(1).max(50).optional().describe('Maximum results (default 10).'),
});
export type HelpSearchQuery = z.infer<typeof HelpSearchSchema>;

export const HelpArticleSlugSchema = z.object({
    slug: z.string().trim().min(1).max(120).describe('Article slug from a search result, e.g. "create-an-invoice".'),
});
