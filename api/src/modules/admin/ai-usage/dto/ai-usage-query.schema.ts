import { z } from 'zod';
import { AccessChannel, AiOperation, AiUsageStatus, IntegrationProvider, ModuleKey } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { AI_FEATURE_KEYS } from '@/integrations/ai/ai-features';

/** Filters shared by the AI usage overview and the call list. */
const filters = {
    from: z.coerce.date().optional().meta({ description: 'Start of the period (ISO 8601, inclusive). Default: 30 days before `to`.', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'End of the period (ISO 8601, exclusive). Default: now.', example: '2027-01-01T00:00:00Z' }),
    feature: z.enum(AI_FEATURE_KEYS as [string, ...string[]]).optional().describe('Only calls of this AI feature (key from `features` in the overview, e.g. `proposals.generate`).'),
    module: z.union([z.nativeEnum(ModuleKey), z.literal('PLATFORM')]).optional().describe('Only calls of features of this app; `PLATFORM` = the in-app AI assistant.'),
    channel: z.nativeEnum(AccessChannel).optional().describe('Only calls made through this channel: `UI` (the app), `API`, `MCP` (external agents), `ASSISTANT` (tools the in-app assistant ran), `AUTOMATION` or `SYSTEM` (background work).'),
    membership_id: z.string().uuid().optional().describe('Only calls made for this member (membership id).'),
    provider: z.nativeEnum(IntegrationProvider).optional().describe('Only calls to this provider: `OPENAI`, `ANTHROPIC` or `TYPESAFE`.'),
    model: z.string().max(200).optional().describe('Only calls to this exact model id.'),
};

export const AiUsageOverviewQuerySchema = z.object({
    ...filters,
    tz: z.string().max(64).optional().meta({ description: 'IANA time zone for the daily / hourly buckets and the weekday × hour heatmap. Default: UTC.', example: 'Europe/Athens' }),
});
export type AiUsageOverviewQuery = z.infer<typeof AiUsageOverviewQuerySchema>;

export const AiUsageEventQuerySchema = BaseListQuerySchema.extend({
    ...filters,
    status: z.nativeEnum(AiUsageStatus).optional().describe('Only calls with this outcome: `SUCCEEDED`, `FAILED` (provider error) or `BLOCKED` (monthly spend limit reached).'),
    operation: z.nativeEnum(AiOperation).optional().describe('Only calls of this kind: `TEXT`, `OBJECT` (structured output), `EMBEDDING`, `AGENT_TURN` or `JUDGE`.'),
    record_type: z.string().max(64).optional().describe('Only calls about records of this type (e.g. `proposal`); combine with `record_id` for one record.'),
    record_id: z.string().max(64).optional().describe('Only calls about this record (with `record_type`).'),
});
export type AiUsageEventQuery = z.infer<typeof AiUsageEventQuerySchema>;
