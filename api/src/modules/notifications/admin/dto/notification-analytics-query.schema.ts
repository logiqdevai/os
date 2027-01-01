import { z } from 'zod';
import { ModuleKey } from 'generated/prisma';

export const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const NotificationAnalyticsQuerySchema = z.object({
    from: z.string().regex(DATE).optional().meta({ description: 'First day of the range (`YYYY-MM-DD`, UTC). Defaults to 29 days before `to`.', example: '2026-12-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Last day of the range (`YYYY-MM-DD`, UTC). Defaults to today. The range may span at most 90 days.', example: '2026-12-31' }),
    module: z.nativeEnum(ModuleKey).optional().describe('Only notifications from this module.'),
    event_key: z.string().max(120).optional().describe('Only notifications of this event key (exact match).'),
});

export type NotificationAnalyticsQuery = z.infer<typeof NotificationAnalyticsQuerySchema>;
