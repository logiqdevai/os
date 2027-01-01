import { z } from 'zod';

export const DraftStatusUpdateSchema = z.object({
    period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: "First day of the reporting period (`YYYY-MM-DD`). Default: the day after the last published update's period end, or 7 days ago.", example: '2026-12-21' }),
    period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Last day of the reporting period (`YYYY-MM-DD`). Default today.', example: '2026-12-27' }),
});

export type DraftStatusUpdateInput = z.infer<typeof DraftStatusUpdateSchema>;

export const DraftStatusUpdateToolSchema = DraftStatusUpdateSchema.extend({ project_id: z.string().uuid() });
