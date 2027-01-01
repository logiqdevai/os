import { z } from 'zod';
import { CommChannel, CommMessageKind } from 'generated/prisma';

export const AnalyticsQuerySchema = z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'First day of the period (UTC, `YYYY-MM-DD`, inclusive). Defaults to 29 days before `to`, giving a 30-day period.', example: '2026-11-01' }),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Last day of the period (UTC, `YYYY-MM-DD`, inclusive). Defaults to today.', example: '2026-11-30' }),
    channel: z.nativeEnum(CommChannel).optional().describe('Only count messages of this channel. Also limits `top_campaigns`.'),
    kind: z.nativeEnum(CommMessageKind).optional().describe('Only count messages of this kind. When omitted, every kind except `NOTIFICATION` is counted.'),
    campaign_id: z.string().uuid().optional().describe('Only count messages of this campaign (UUID).'),
});

export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;
