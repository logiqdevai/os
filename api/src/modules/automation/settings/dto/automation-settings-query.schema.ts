import { z } from 'zod';
import { ModuleKey } from 'generated/prisma';

export const CatalogQuerySchema = z.object({
    module: z.nativeEnum(ModuleKey).optional().describe('Only triggers of this module.'),
    search: z.string().optional().describe('Case-insensitive text matched against the trigger key and name.'),
});

export const LookupQuerySchema = z.object({
    kind: z.string().max(40).describe('Record kind: `company`, `contact`, `deal`, `lead`, `project`, `task`, `ticket`, `channel`, `space`, `contract`, `proposal` or `invoice`.'),
    search: z.string().max(100).optional().describe('Text to search for in the records of that kind.'),
    id: z.string().max(100).optional().describe('Look up one record by ID, e.g. to show the label of a value already saved in a block.'),
});

export const ScopeQuerySchema = z.object({ search: z.string().max(100).optional().describe('Case-insensitive text matched against team and project names.') });

export const UsageQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).optional().default(30).describe('Number of days to cover, counting back from today (1–90, default 30).') });
