import { z } from 'zod';

export const MergeEntitySchema = z.enum(['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD', 'CRM_DEAL']);

export const MergePreviewQuerySchema = z.object({
    entity_type: MergeEntitySchema.describe('Type of the records to compare.'),
    ids: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().uuid()).min(2).max(5)).meta({ description: 'IDs of the 2–5 records to compare, comma-separated. Put the intended survivor first.', example: '6f1c2a9e-1b7d-4c43-9a51-0e2f5d8b7c10,0b8e4d21-7f3a-4e6b-8c95-2d1a6f9e3b47' }),
});

export type MergePreviewQuery = z.infer<typeof MergePreviewQuerySchema>;

export const MergeSchema = z.object({
    entity_type: MergeEntitySchema.describe('Type of the records to merge.'),
    survivor_id: z.string().uuid().describe('Record that remains. It keeps its ID and receives the related records of the others.'),
    merged_ids: z.array(z.string().uuid()).min(1).max(4).describe('Records merged into the survivor (1–4). They are archived with `merged_into_id` pointing to the survivor.'),
    /** `{ field: record_id }` — the record whose value the survivor keeps (default: the survivor's own value). */
    field_choices: z.record(z.string(), z.string().uuid()).optional().default({}).meta({ description: "For fields that differ, the record whose value the survivor keeps, as `{ field: record_id }`. Fields left out keep the survivor's value. Only fields listed by the preview can be chosen.", example: { phone: '0b8e4d21-7f3a-4e6b-8c95-2d1a6f9e3b47' } }),
    /** `updated_at` of every record as seen in the preview; a newer change blocks the merge (409 merge_conflict). */
    expected_updated_at: z.record(z.string(), z.string()).optional().meta({ description: 'Optimistic lock: `updated_at` of each record as returned by the preview, keyed by record ID. If any record changed since, the merge fails with `409` `merge_conflict`.', example: { '6f1c2a9e-1b7d-4c43-9a51-0e2f5d8b7c10': '2026-03-02T09:30:00.000Z' } }),
});

export type MergeInput = z.infer<typeof MergeSchema>;
