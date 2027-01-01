import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { z } from 'zod';

export const CsatQuerySchema = BaseListQuerySchema.extend({
    from: z.coerce.date().optional().meta({ description: 'Only ratings submitted at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only ratings submitted at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
    agent_membership_id: z.string().uuid().optional().describe('Only ratings about this agent (membership ID). Another agent than yourself needs `support.analytics.read`; otherwise the filter is ignored.'),
    company_id: z.string().uuid().optional().describe('Only ratings of tickets or conversations of this customer (CRM company ID).'),
    rating: z.coerce.number().int().min(1).max(5).optional().describe('Only ratings with this value (1 to 5).'),
});

export type CsatQuery = z.infer<typeof CsatQuerySchema>;
