import { z } from 'zod';
import { ContractAiFindingKind, ContractAiFindingStatus, ContractObligationType, ContractRiskLevel } from 'generated/prisma';

export const FindingQuerySchema = z.object({
    status: z.nativeEnum(ContractAiFindingStatus).optional().describe('Only findings in this state: `OPEN` (not decided yet), `ACCEPTED` or `DISMISSED`.'),
    severity: z.nativeEnum(ContractRiskLevel).optional().describe('Only findings of this severity: `LOW`, `MEDIUM`, `HIGH` or `CRITICAL`.'),
    kind: z.nativeEnum(ContractAiFindingKind).optional().describe('Only findings of this kind, e.g. `MISSING_CLAUSE` or `UNUSUAL_PAYMENT_TERMS`.'),
});

export type FindingQuery = z.infer<typeof FindingQuerySchema>;

export const DecideFindingSchema = z.object({
    status: z.enum([ContractAiFindingStatus.ACCEPTED, ContractAiFindingStatus.DISMISSED]).describe('Your decision: `ACCEPTED` (the finding is valid) or `DISMISSED` (not relevant; needs `resolution_note`).'),
    resolution_note: z.string().trim().max(2000).optional().describe('Why you accepted or dismissed the finding. Required when `status` is `DISMISSED`.'),
});

export type DecideFindingDto = z.infer<typeof DecideFindingSchema>;

export const ReviewExtractionSchema = z.object({
    decision: z.enum(['CONFIRM', 'REJECT']).describe('`CONFIRM` turns the suggestion into a tracked obligation; `REJECT` discards it (status `CANCELLED`).'),
    /** Corrections made by the reviewer before confirming. */
    title: z.string().min(1).max(200).optional().describe('Corrected title. Used only with `CONFIRM`; omit to keep the suggested title.'),
    type: z.nativeEnum(ContractObligationType).optional().describe('Corrected obligation type. Used only with `CONFIRM`.'),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().meta({ description: 'Corrected due date (`YYYY-MM-DD`), or `null` to clear it. Used only with `CONFIRM`; omit to keep the suggested date.', example: '2027-03-31' }),
    frequency: z.enum(['none', 'weekly', 'monthly', 'quarterly', 'annual']).nullish().describe('How often the obligation repeats. `none` or `null` makes it one-off. Used only with `CONFIRM`.'),
    responsible_membership_id: z.string().uuid().nullish().describe('Membership ID of the team member responsible for the obligation, or `null` for nobody. Used only with `CONFIRM`.'),
});

export type ReviewExtractionDto = z.infer<typeof ReviewExtractionSchema>;
