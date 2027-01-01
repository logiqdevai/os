import { z } from 'zod';

export const AnalyticsQuerySchema = z.object({
    from: z.coerce.date().optional().meta({ description: 'Start of the period (ISO 8601). Default: 30 days before `to`.', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'End of the period (ISO 8601). Default: now.', example: '2026-12-31T23:59:59Z' }),
    team_id: z.string().uuid().optional().describe('Only tickets and conversations of this team.'),
    inbox_id: z.string().uuid().optional().describe('Only tickets and conversations of this inbox.'),
    category_id: z.string().uuid().optional().describe('Only tickets in this category.'),
    company_id: z.string().uuid().optional().describe('Only tickets of this customer (CRM company ID).'),
    assignee_membership_id: z.string().uuid().optional().describe('Only tickets assigned to this member (membership ID).'),
});

export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;
