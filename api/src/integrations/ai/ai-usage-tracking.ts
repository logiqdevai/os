import { AccessChannel, AuditActorType } from 'generated/prisma';
import { channelColumn, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { automationRunStorage } from '@/shared/context/automation-run.context';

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
