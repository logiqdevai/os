import { z } from 'zod';

export const ContractAnalyticsQuerySchema = z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Start of the range (`YYYY-MM-DD`, inclusive). Defaults to 365 days before `to`.', example: '2026-01-01' }),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'End of the range (`YYYY-MM-DD`, inclusive). Defaults to now.', example: '2026-12-31' }),
    type_id: z.string().uuid().optional().describe('Only contracts of this contract type.'),
    owner_membership_id: z.string().uuid().optional().describe('Only contracts owned by this member.'),
});

export type ContractAnalyticsQuery = z.infer<typeof ContractAnalyticsQuerySchema>;
