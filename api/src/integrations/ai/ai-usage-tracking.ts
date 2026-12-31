import { AccessChannel, AiOperation, AiUsageStatus, AuditActorType } from 'generated/prisma';
import { channelColumn, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { automationRunStorage } from '@/modules/automation/engine/engine.utils';
import { AiFeatureKey } from './ai-features';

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

/** Who made the call, from the request context, or the automation run it runs inside, or SYSTEM. */
export function aiCallActor(ctx: OrgContext | null | undefined) {
    const run = automationRunStorage.getStore();
    const channel: AccessChannel = ctx ? (channelColumn(ctx.channel) as AccessChannel) : run ? AccessChannel.AUTOMATION : AccessChannel.SYSTEM;
    return {
        channel,
        actor_type: (ctx?.actor_type ?? 'SYSTEM') as AuditActorType,
        actor_membership_id: ctx?.membership_id ?? null,
        api_key_id: ctx?.api_key_id ?? null,
        service_account_id: ctx?.service_account_id ?? null,
        oauth_grant_id: ctx?.oauth_grant_id ?? null,
        mcp_tool: ctx?.mcp?.tool_name ?? null,
        api_call_id: ctx?.mcp?.call_id ?? null,
        automation_run_id: run?.run_id ?? null,
    };
}
