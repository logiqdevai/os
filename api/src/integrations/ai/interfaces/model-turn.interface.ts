import type { AiTokenUsage } from '../pricing/interfaces/model-pricing.interface';
import type { OrgAiProvider } from './org-ai.interface';

/** Text the model wrote. */
export interface ModelTextPart {
    type: 'text';
    text: string;
}

/** A tool call of the model and, once it ran, what the model sees as its result. */
export interface ModelToolCallPart {
    type: 'tool_call';
    id: string;
    name: string;
    input: Record<string, unknown>;
    /** JSON or text, truncated by the caller. */
    result?: string;
    is_error?: boolean;
}

/** A tool call as the turn returns it: ready to run, or already answered with an INVALID_JSON error. */
export interface ModelTurnToolCallPart extends ModelToolCallPart {
    status: 'pending' | 'failed';
}

/** One message of the history in provider-neutral form, oldest first. */
export type ModelHistoryItem =
    | { role: 'user'; text: string }
    | { role: 'assistant'; parts: (ModelTextPart | ModelToolCallPart)[]; provider_content: unknown; provider: OrgAiProvider | null; model: string | null };

/** A tool the model can call, as JSON Schema. */
export interface ModelToolDefinition {
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
}

export type ModelToolInputResult = { ok: true; input: Record<string, unknown> } | { ok: false; error: string };

/** Checks the input of a tool call before the turn returns it; a rejected input goes back to the model as an error. */
export type ModelToolInputParser = (name: string, input: unknown) => ModelToolInputResult;

export interface ModelTurnRequest {
    apiKey: string;
    model: string;
    system: string;
    history: ModelHistoryItem[];
    tools: ModelToolDefinition[];
    /** `none`: the model must answer in text. Keep `tools` filled: a history with tool calls needs their definitions. Default `auto`. */
    toolChoice?: 'auto' | 'none';
    /** Default: any JSON object is accepted, for callers that validate when they run the tool. */
    parseToolInput?: ModelToolInputParser;
    /** OpenAI connection settings (proxy / Azure base URL, organization, project). */
    openai?: { baseUrl?: string; organization?: string; project?: string };
    signal?: AbortSignal;
}

export interface ModelTurnResult {
    /** Text and tool calls in the order the model wrote them; tool calls start `pending` (or `failed` with an INVALID_JSON result). */
    parts: (ModelTextPart | ModelTurnToolCallPart)[];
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
