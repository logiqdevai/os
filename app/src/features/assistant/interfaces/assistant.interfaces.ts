/** In-app AI assistant — shapes of api/src/modules/assistant (serializeMessage / AssistantStreamEvent). */
export type AssistantToolStatus = "pending" | "awaiting_approval" | "running" | "done" | "failed" | "rejected";

export interface AssistantTextPart {
    type: "text";
    text: string;
}

export interface AssistantToolCallPart {
    type: "tool_call";
    id: string;
    /** search_guide · read_guide_article · find_tools · run_tool */
    name: string;
    input: Record<string, unknown>;
    status: AssistantToolStatus;
    result?: string;
    is_error?: boolean;
    /** run_tool: the MCP tool it runs and its title. */
    target_tool?: string;
    target_title?: string;
    read_only?: boolean;
    sensitive?: boolean;
    /** Ran without a card: the member set the tool to Always allow. */
    auto_approved?: boolean;
    /** awaiting_approval: "Always allow" may be offered (not sensitive, not restricted by the organization). */
    can_always_allow?: boolean;
    api_call_id?: string;
}

export type AssistantPart = AssistantTextPart | AssistantToolCallPart;
export type AssistantMessageStatus = "STREAMING" | "AWAITING_APPROVAL" | "COMPLETE" | "FAILED";

export interface AssistantMessage {
    id: string;
    role: "USER" | "ASSISTANT";
    status: AssistantMessageStatus;
    parts: AssistantPart[];
    page: { path: string | null; title: string | null } | null;
    error: string | null;
    model: string | null;
    created_at: string;
}

export interface AssistantConversationSummary {
    id: string;
    title: string | null;
    provider: string | null;
    model: string | null;
    last_message_at: string;
    created_at: string;
}

export interface AssistantConversation extends AssistantConversationSummary {
    input_tokens: number;
    output_tokens: number;
    cost_usd: number | null;
    messages: AssistantMessage[];
}

export interface AssistantStatus {
    configured: boolean;
    provider: "openai" | "anthropic" | null;
    model: string | null;
    spend_limit_reached: boolean;
    can_manage_integrations: boolean;
    /** organizations.mcp_tools.manage: link to Admin → MCP tool permissions. */
    can_manage_tool_policy: boolean;
    message: string | null;
}

export type AssistantStreamEvent =
    | { event: "conversation"; data: { id: string; title: string | null } }
    | { event: "message.created"; data: { message: AssistantMessage } }
    | { event: "message.updated"; data: { message: AssistantMessage } }
    | { event: "text.delta"; data: { message_id: string; text: string } }
    | { event: "text.reset"; data: { message_id: string } }
    | { event: "error"; data: { message: string; code: string } }
    | { event: "done"; data: { status: "complete" | "awaiting_approval" | "failed" } };
