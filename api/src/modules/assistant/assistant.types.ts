import type { OrgAiProvider } from '@/integrations/ai/services/org-ai.service';
import type { AiTokenUsage } from '@/integrations/ai/pricing/model-pricing.service';

/** Text the model wrote. */
export interface AssistantTextPart {
    type: 'text';
    text: string;
}

/**
 * A tool call of the model and, once known, its result (21). `name` is one of the assistant's own tools (ASSISTANT_TOOLS);
 * for `run_tool` the MCP tool it runs is `target_tool`.
 *   pending → (running → done | failed)            reads
 *   pending → awaiting_approval → running → done | failed   writes in mode Ask, after the member clicks Approve
 *   pending → running → done | failed (auto_approved)        writes the member set to Always allow
 *                              ↘ rejected                    the member clicked Cancel or moved on
 */
export interface AssistantToolCallPart {
    type: 'tool_call';
    id: string;
    name: string;
    input: Record<string, unknown>;
    status: 'pending' | 'awaiting_approval' | 'running' | 'done' | 'failed' | 'rejected';
    /** What the model sees as the tool result (JSON or text, truncated). */
    result?: string;
    is_error?: boolean;
    /** run_tool only: the MCP tool and how it is classified. */
    target_tool?: string;
    target_title?: string;
    read_only?: boolean;
    sensitive?: boolean;
    /** run_tool writes: ran without a card because the member set the tool to Always allow (shown "Allowed automatically"). */
    auto_approved?: boolean;
    /** awaiting_approval only: "Always allow" may be offered (not sensitive, not restricted by the organization policy). */
    can_always_allow?: boolean;
    /** ApiCall row of the run (Admin → Agent & API activity). */
    api_call_id?: string;
}

export type AssistantPart = AssistantTextPart | AssistantToolCallPart;

/** One message of the history in provider-neutral form, oldest first. */
export type AssistantHistoryItem =
    | { role: 'user'; text: string }
    | { role: 'assistant'; parts: AssistantPart[]; provider_content: unknown; provider: OrgAiProvider | null; model: string | null };

/** A tool the model can call, as JSON Schema. */
export interface AssistantToolDefinition {
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
}

export interface ModelTurnRequest {
    apiKey: string;
    model: string;
    system: string;
    history: AssistantHistoryItem[];
    tools: AssistantToolDefinition[];
    /** OpenAI connection settings (proxy / Azure base URL, organization, project). */
    openai?: { baseUrl?: string; organization?: string; project?: string };
    signal?: AbortSignal;
}

export interface ModelTurnResult {
    /** Text and tool calls in the order the model wrote them; tool calls start `pending` (or `failed` with an INVALID_JSON result). */
    parts: AssistantPart[];
    /** The provider's raw content blocks, replayed on the next turn with the same provider and model (null when not needed). */
    provider_content: unknown;
    stop: 'end' | 'tool_use' | 'max_tokens' | 'refusal' | 'failed';
    /** Shown to the member when the turn could not finish normally. */
    stop_message?: string;
    usage: AiTokenUsage;
}

export interface ModelTurnCallbacks {
    onText(delta: string): void;
    /** The provider stream was re-issued after a broken tool input: drop the text streamed so far for this message. */
    onReset(): void;
}

/** Server-sent events of a chat turn (POST …/messages and …/approvals answer with text/event-stream). */
export type AssistantStreamEvent =
    | { event: 'conversation'; data: { id: string; title: string | null } }
    | { event: 'message.created'; data: { message: unknown } }
    | { event: 'text.delta'; data: { message_id: string; text: string } }
    | { event: 'text.reset'; data: { message_id: string } }
    | { event: 'message.updated'; data: { message: unknown } }
    | { event: 'error'; data: { message: string; code: string } }
    | { event: 'done'; data: { status: 'complete' | 'awaiting_approval' | 'failed' } };
