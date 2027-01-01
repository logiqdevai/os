import { AiFeatureKey } from '../ai-features';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AiOperation, AiUsageStatus } from 'generated/prisma';

/**
 * What an AI call is for and who it is made for. Every caller of the shared AI layer passes one, so each call leaves an
 * AiUsageEvent that Admin → AI usage can group by feature, person, channel and record.
 */
export interface AiCallTrack {
    feature: AiFeatureKey;
    /** The request's context (person, API key, service account, MCP tool). Omit for background work without a person. */
    ctx?: OrgContext | null;
    /** Record the call is about, for the link in the activity list (e.g. `{ type: 'proposal', id }`). */
    record?: { type: string; id: string } | null;
}

/** Details of one call for OrgAiService.recordUsage. */
export interface AiCallOutcome {
    track: AiCallTrack;
    operation: AiOperation;
    /** Default SUCCEEDED. BLOCKED calls never reached the provider and are not added to the daily rollup. */
    status?: AiUsageStatus;
    latency_ms?: number | null;
    error_message?: string | null;
}
