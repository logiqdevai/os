import { createOpenAI } from '@ai-sdk/openai';
import { jsonSchema, streamText, tool, type ModelMessage, type ToolSet } from 'ai';
import { parseAssistantToolInput } from '../assistant-tools.service';
import { AssistantHistoryItem, AssistantPart, ModelTurnCallbacks, ModelTurnRequest, ModelTurnResult } from '../assistant.types';

const MAX_OUTPUT_TOKENS = 16_000;

/**
 * JSON schema without `propertyNames` (Zod records emit it): OpenAI does not support it, and the AI SDK would drop it
 * anyway while logging a warning for every tool on every turn. The tool's own Zod schema still checks the keys.
 */
function openAiSchema(schema: unknown): unknown {
    if (Array.isArray(schema)) return schema.map(openAiSchema);
    if (!schema || typeof schema !== 'object') return schema;
    return Object.fromEntries(Object.entries(schema as Record<string, unknown>).filter(([k]) => k !== 'propertyNames').map(([k, v]) => [k, openAiSchema(v)]));
}

/** History → AI SDK messages. OpenAI needs no provider-specific replay, so every turn is rebuilt from the neutral parts. */
function toModelMessages(history: AssistantHistoryItem[]): ModelMessage[] {
    const out: ModelMessage[] = [];
    for (const item of history) {
        if (item.role === 'user') {
            out.push({ role: 'user', content: item.text });
            continue;
        }
        const content = item.parts.map((p) =>
            p.type === 'text' ? { type: 'text' as const, text: p.text } : { type: 'tool-call' as const, toolCallId: p.id, toolName: p.name, input: p.input },
        );
        if (!content.length) continue;
        out.push({ role: 'assistant', content });
        const calls = item.parts.filter((p) => p.type === 'tool_call');
        if (calls.length) {
            out.push({
                role: 'tool',
                content: calls.map((c) => ({
                    type: 'tool-result' as const,
                    toolCallId: c.id,
                    toolName: c.name,
                    output: c.is_error ? { type: 'error-text' as const, value: c.result ?? 'Failed.' } : { type: 'text' as const, value: c.result ?? 'No result.' },
                })),
            });
        }
    }
    return out;
}

/** One model response on an OpenAI connection (streamed, single step: the caller runs the tools and loops). */
export async function runOpenAiTurn(req: ModelTurnRequest, cb: ModelTurnCallbacks): Promise<ModelTurnResult> {
    const openai = createOpenAI({ apiKey: req.apiKey, baseURL: req.openai?.baseUrl, organization: req.openai?.organization, project: req.openai?.project });
    // No `execute`: the AI SDK returns the tool calls instead of running them, so writes can wait for the member's approval.
    const tools: ToolSet = Object.fromEntries(req.tools.map((t) => [t.name, tool({ description: t.description, inputSchema: jsonSchema(openAiSchema(t.input_schema) as never) })]));
    let failure: unknown = null;
    const result = streamText({
        model: openai(req.model),
        system: req.system,
        messages: toModelMessages(req.history),
        tools,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        abortSignal: req.signal,
        onError: ({ error }) => {
            failure = error;
        },
    });
    for await (const delta of result.textStream) cb.onText(delta);
    if (failure) throw failure;

    const [text, calls, finish, usage] = await Promise.all([result.text, result.toolCalls, result.finishReason, result.usage]);
    const parts: AssistantPart[] = [];
    if (text) parts.push({ type: 'text', text });
    for (const c of calls) {
        const checked = parseAssistantToolInput(c.toolName, c.input);
        parts.push(
            !('error' in checked)
                ? { type: 'tool_call', id: c.toolCallId, name: c.toolName, input: checked.input, status: 'pending' }
                : { type: 'tool_call', id: c.toolCallId, name: c.toolName, input: (c.input ?? {}) as Record<string, unknown>, status: 'failed', is_error: true, result: JSON.stringify({ INVALID_JSON: JSON.stringify(c.input ?? null), error: 'error' in checked ? checked.error : '' }) },
        );
    }
    const tokens = { input_tokens: usage?.inputTokens ?? 0, output_tokens: usage?.outputTokens ?? 0 };
    if (finish === 'length') return { parts: parts.filter((p) => p.type === 'text'), provider_content: null, usage: tokens, stop: 'max_tokens', stop_message: 'The answer was too long and was cut off. Ask for a shorter answer or split the request.' };
    if (finish === 'content-filter') return { parts: parts.filter((p) => p.type === 'text'), provider_content: null, usage: tokens, stop: 'refusal', stop_message: 'The AI model declined this request.' };
    if (finish === 'error' || finish === 'interrupted') return { parts: [], provider_content: null, usage: tokens, stop: 'failed', stop_message: 'The AI model stopped unexpectedly. Try again.' };
    return { parts, provider_content: null, usage: tokens, stop: parts.some((p) => p.type === 'tool_call') ? 'tool_use' : 'end' };
}
