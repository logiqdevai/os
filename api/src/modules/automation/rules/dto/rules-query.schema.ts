import { z } from 'zod';
import { ModuleKey, RecordEntityType } from 'generated/prisma';

export const ForRecordQuerySchema = z.object({ entity_type: z.nativeEnum(RecordEntityType).describe('Record type of the page, e.g. `CRM_DEAL`, `CRM_COMPANY` or `TICKET`.') });

export const TemplateQuerySchema = z.object({
    module: z.nativeEnum(ModuleKey).optional().describe('Only templates of this module.'),
    category: z.string().optional().describe('Only templates in this category (exact match).'),
    search: z.string().optional().describe('Case-insensitive text matched against the template name and description.'),
});
