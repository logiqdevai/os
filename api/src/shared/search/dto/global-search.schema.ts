import { z } from 'zod';
import { ModuleKey } from 'generated/prisma';

export const GlobalSearchQuerySchema = z.object({
    q: z.string().trim().min(2).max(200).describe('Free text: a title, name, description or message text, a reference (WEB-12, TCK-104, INV-2026-001) or a record id'),
    /** Only these apps (ModuleKey values, comma separated in the query string). */
    modules: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.nativeEnum(ModuleKey)).max(30)).optional().describe('Only search these apps: module keys, comma-separated (such as `CRM,PROJECTS`).'),
    /** Only these record types (e.g. task, crm_deal). */
    types: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().max(60)).max(60)).optional().describe('Only these record types, comma-separated (such as `task,crm_deal`).'),
    /** Results per record type (more when one app or type is chosen). */
    limit: z.coerce.number().int().min(1).max(50).optional().describe('Results per record type (1–50). Default 5, or 20 when `modules` or `types` narrows the search.'),
});
export type GlobalSearchQuery = z.infer<typeof GlobalSearchQuerySchema>;
