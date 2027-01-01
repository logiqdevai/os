import type { PaginationMeta } from "@/interfaces/pagination/pagination.interface";

export type ApiCallStatus = "SUCCEEDED" | "FAILED" | "DENIED" | "AWAITING_CONFIRMATION" | "REJECTED" | "EXPIRED";
/** Calls are logged only from outside the web app. */
/** ASSISTANT: tool calls of the in-app AI assistant (run as the member who chats with it). */
export type ApiCallChannel = "MCP" | "ASSISTANT" | "API";
export type ApiCallActorKind = "service_account" | "api_key" | "member" | "scim";

interface PersonName {
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string;
}

/** One ApiCall row: an MCP tool call or a REST request made outside the app. */
export interface ApiCall {
    id: string;
    channel: ApiCallChannel;
    /** MCP tool name, or `METHOD /route/pattern` for REST. */
    operation: string;
    http_method: string | null;
    http_status: number | null;
    permission_key: string | null;
    module: string | null;
    actor_type: string;
    client_name: string | null;
    resource_type: string | null;
    resource_id: string | null;
    status: ApiCallStatus;
    requires_confirmation: boolean;
    confirmed_at: string | null;
    rejected_at: string | null;
    input_summary: Record<string, unknown> | null;
    error_code: string | null;
    duration_ms: number | null;
    ip_address: string | null;
    created_at: string;
    service_account: { id: string; name: string } | null;
    api_key: { id: string; name: string; key_prefix: string } | null;
    actor_member: PersonName | null;
    /** SCIM provisioning call: the identity provider's token (01 §68). */
    scim_token: { id: string; name: string; token_prefix: string } | null;
    confirmed_by: PersonName | null;
    can_decide: boolean;
}

export interface ApiCallList {
    data: ApiCall[];
    pagination: PaginationMeta & { has_next: boolean; has_prev: boolean };
    awaiting_confirmation: number;
    /** Calls per channel in the last 24 hours. */
    last_24h: Record<ApiCallChannel, number>;
}
