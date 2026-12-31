import { z } from 'zod';
import { CrmImportStatus } from 'generated/prisma';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

export const IMPORT_ENTITIES = ['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD', 'CRM_DEAL'] as const;

export const ImportEntitySchema = z.enum(IMPORT_ENTITIES);

/** How rows that match an existing record are handled (02 §22). */
export const DuplicateStrategySchema = z.object({
    mode: z.enum(['skip', 'update', 'create']).default('skip').describe('What to do with a row that matches an existing record: `skip` it (default), `update` the record (needs the update permission of the type), or `create` a new record anyway without matching.'),
    /** Match key from `MATCH_KEYS` (email, domain, vat_number, name). */
    match_key: z.string().max(40).default('name').describe('Field used to find an existing record. Companies: `name`, `domain`, `vat_number` or `email`; contacts: `email` or `name` (first + last); leads: `email` or `name`; deals: `name`. Matching is case-insensitive.'),
});
export type DuplicateStrategy = z.infer<typeof DuplicateStrategySchema>;

export const ImportMappingSchema = z.object({
    /** CSV header → field key (`name`, `email`, … or `cf:<custom field key>`); missing/empty = ignored. */
    field_mapping: z.record(z.string(), z.string().max(80)).meta({ description: 'CSV header to target field key, as listed by the import fields endpoint. Custom fields use `cf:<key>`. Columns mapped to an empty string or left out are ignored. Each field can be mapped once.', example: { 'Company name': 'name', Website: 'website', Tier: 'cf:contract_tier' } }),
    duplicate_strategy: DuplicateStrategySchema.describe('How rows that match an existing record are handled.'),
    /** Also save this mapping for later imports under this name (CrmImportMapping). */
    save_as: z.string().trim().min(1).max(80).optional().describe('Also save this mapping under this name for later imports of the same record type. An existing mapping with the same name is overwritten.'),
});
export type ImportMappingInput = z.infer<typeof ImportMappingSchema>;

export const ImportQuerySchema = BaseListQuerySchema.extend({
    entity_type: ImportEntitySchema.optional().describe('Only imports of this record type.'),
    status: csv(z.nativeEnum(CrmImportStatus)).meta({ description: 'Only imports in these statuses, comma-separated.', example: 'COMPLETED,FAILED' }),
});
export type ImportQuery = z.infer<typeof ImportQuerySchema>;

export const ImportFieldsQuerySchema = z.object({ entity_type: ImportEntitySchema.describe('Record type to import: `CRM_COMPANY`, `CRM_CONTACT`, `CRM_LEAD` or `CRM_DEAL`.') });
