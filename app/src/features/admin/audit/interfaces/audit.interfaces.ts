import type { UserSummary } from "@/features/admin/members/interfaces/members.interfaces";
import type { AccessChannel } from "@/interfaces/access-channel/access-channel.interface";

export type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED";
export type AuditActorType = "USER" | "SERVICE_ACCOUNT" | "SYSTEM" | "PLATFORM_ADMIN";

export interface AuditEvent {
    id: string;
    event_type: string;
    actor_type: AuditActorType;
    actor_user_id: string | null;
    actor_service_account_id: string | null;
    resource_type: string | null;
    resource_id: string | null;
    branch_id: string | null;
    outcome: AuditOutcome;
    metadata: Record<string, unknown> | null;
    ip_address: string | null;
    user_agent: string | null;
    /** Channel the action came from, and the credential and MCP client behind it. */
    channel: AccessChannel;
    actor_membership_id: string | null;
    api_key_id: string | null;
    mcp_tool_name: string | null;
    mcp_client_name: string | null;
    mcp_tool_call_id: string | null;
    confirmed_by_membership_id: string | null;
    created_at: string;
    actor_user: UserSummary | null;
    actor_service_account?: { id: string; name: string } | null;
    api_key?: { id: string; name: string; key_prefix: string } | null;
    /** Member who confirmed the sensitive MCP call that caused this event. */
    confirmed_by?: UserSummary | null;
}

export interface AuditEventDetail extends AuditEvent {
    related: { id: string; event_type: string; created_at: string; outcome: AuditOutcome; actor_user: UserSummary | null }[];
}

export interface AuditEventType {
    event_type: string;
    resource: string;
    sensitive: boolean;
    notifyAdmins: boolean;
    description: string;
}
