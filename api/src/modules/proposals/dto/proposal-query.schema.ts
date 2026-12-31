import { z } from 'zod';
import { ProposalEventType, ProposalStatus } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export const ProposalQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(ProposalStatus)).meta({ description: 'Only proposals in these statuses, comma-separated.', example: 'SENT,VIEWED' }),
    owner_membership_id: z.string().uuid().optional().describe('Only proposals owned by this member.'),
    /** `me` = proposals owned by the caller. */
    owner: z.enum(['me']).optional().describe('`me` returns only proposals you own.'),
    company_id: z.string().uuid().optional().describe('Only proposals for this customer company.'),
    /** Proposals addressed to this CRM contact. */
    contact_id: z.string().uuid().optional().describe('Only proposals addressed to this CRM contact.'),
    deal_id: z.string().uuid().optional().describe('Only proposals linked to this CRM deal.'),
    project_id: z.string().uuid().optional().describe('Only proposals linked to this project.'),
    /** Sent / viewed proposals whose valid_until falls within N days. */
    expiring_within_days: z.coerce.number().int().min(1).max(365).optional().meta({ description: 'Only sent, viewed or changes-requested proposals whose `valid_until` falls between today and N days from now. Combined with `status`, both apply.', example: 7 }),
    archived: boolish.describe('`true` returns only archived proposals; otherwise archived ones are excluded.'),
});
export type ProposalQuery = z.infer<typeof ProposalQuerySchema>;

export const ProposalTemplateQuerySchema = BaseListQuerySchema.extend({
    archived: boolish.describe('`true` returns only archived templates; otherwise archived ones are excluded.'),
    work_type: z.string().optional().meta({ description: 'Only templates for this kind of work.', example: 'website' }),
    language: z.string().optional().meta({ description: 'Only templates in this language.', example: 'en' }),
});
export type ProposalTemplateQuery = z.infer<typeof ProposalTemplateQuerySchema>;

export const ProposalAnalyticsQuerySchema = z.object({
    from: z.string().optional().meta({ description: 'Start date (YYYY-MM-DD). Defaults to the first day of the month 11 months ago.', example: '2026-01-01' }),
    to: z.string().optional().meta({ description: 'End date (ISO 8601). A bare date (YYYY-MM-DD) includes that whole day (UTC). Defaults to now.', example: '2026-12-31' }),
    owner_membership_id: z.string().uuid().optional().describe('Only proposals owned by this member.'),
});
export type ProposalAnalyticsQuery = z.infer<typeof ProposalAnalyticsQuerySchema>;

export const ProposalEventQuerySchema = BaseListQuerySchema.extend({
    type: csv(z.nativeEnum(ProposalEventType)),
    proposal_id: z.string().uuid().optional(),
});
export type ProposalEventQuery = z.infer<typeof ProposalEventQuerySchema>;

/** /proposals/tracking — customer activity feed across proposals (dates are YYYY-MM-DD, default last 30 days). */
export const ProposalTrackingQuerySchema = BaseListQuerySchema.extend({
    type: csv(z.nativeEnum(ProposalEventType)).meta({ description: 'Only events of these types, comma-separated.', example: 'VIEWED,DOWNLOADED' }),
    proposal_id: z.string().uuid().optional().describe('Only events of this proposal.'),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Start date (YYYY-MM-DD). Defaults to 30 days ago.', example: '2026-12-01' }),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'End date (YYYY-MM-DD), inclusive. Defaults to today.', example: '2026-12-31' }),
});
export type ProposalTrackingQuery = z.infer<typeof ProposalTrackingQuerySchema>;

export const LookupQuerySchema = z.object({
    kind: z.enum(['companies', 'contacts', 'deals', 'members', 'projects']).describe('Which records to look up.'),
    search: z.string().trim().optional().describe('Matches names, and emails for contacts and members.'),
    company_id: z.string().uuid().optional().describe('Narrows contacts, deals and projects to this company.'),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20).describe('Maximum number of rows (1–50, default 20).'),
});
export type LookupQuery = z.infer<typeof LookupQuerySchema>;
