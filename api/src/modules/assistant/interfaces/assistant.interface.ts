import type { OrgAiProvider } from '@/integrations/ai/interfaces/org-ai.interface';
import type { ModelTextPart, ModelToolCallPart } from '@/integrations/ai/interfaces/model-turn.interface';

/**
 * A tool call of the model and, once known, its result (21). `name` is one of the assistant's own tools (ASSISTANT_TOOLS);
 * for `run_tool` the MCP tool it runs is `target_tool`.
 *   pending → (running → done | failed)            reads
 *   pending → awaiting_approval → running → done | failed   writes in mode Ask, after the member clicks Approve
 *   pending → running → done | failed (auto_approved)        writes the member set to Always allow
 *                              ↘ rejected                    the member clicked Cancel or moved on
 */
export interface AssistantToolCallPart extends ModelToolCallPart {
    status: 'pending' | 'awaiting_approval' | 'running' | 'done' | 'failed' | 'rejected';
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

export type AssistantPart = ModelTextPart | AssistantToolCallPart;

/** One message of the history in provider-neutral form, oldest first. */
export type AssistantHistoryItem =
    | { role: 'user'; text: string }
    | { role: 'assistant'; parts: AssistantPart[]; provider_content: unknown; provider: OrgAiProvider | null; model: string | null };

/** Server-sent events of a chat turn (POST …/messages and …/approvals answer with text/event-stream). */
export type AssistantStreamEvent =
    | { event: 'conversation'; data: { id: string; title: string | null } }
    | { event: 'message.created'; data: { message: unknown } }
    | { event: 'text.delta'; data: { message_id: string; text: string } }
    | { event: 'text.reset'; data: { message_id: string } }
    | { event: 'message.updated'; data: { message: unknown } }
    | { event: 'error'; data: { message: string; code: string } }
    | { event: 'done'; data: { status: 'complete' | 'awaiting_approval' | 'failed' } };

export interface UserPageContext {
    path?: string | null;
    title?: string | null;
    /** The record the page shows, resolved on the server (AssistantPageContextService), e.g. channel "lunch" (id …). */
    record?: string | null;
    /** The exact context line the model saw with this message (kept so the history never changes). */
    context_line?: string;
}
