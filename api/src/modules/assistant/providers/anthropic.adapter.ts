import Anthropic from '@anthropic-ai/sdk';
import type { BetaContentBlock, BetaContentBlockParam, BetaMessage, BetaMessageParam, BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { anthropicClient, SERVER_FALLBACK_BETA, supportsServerFallbacks } from '@/integrations/ai/utils/anthropic.utils';
import { parseAssistantToolInput } from '../assistant-tools.service';
import { AssistantHistoryItem, AssistantPart, ModelTurnCallbacks, ModelTurnRequest, ModelTurnResult } from '../assistant.types';

/** Room for a long answer plus thinking; streaming keeps big values safe from HTTP timeouts. */
const MAX_TOKENS = 64_000;
/** Re-issues of one turn when a streamed tool input cannot be parsed or the connection drops mid-stream. */
const MAX_STREAM_RETRIES = 2;

/** Models that take `output_config.effort` (Claude 4.6 and later). */
const supportsEffort = (model: string) => /^claude-(fable|mythos|opus-(4-[6-9]|5)|sonnet-(4-6|5)|haiku-5)/.test(model);

/**
 * History → Anthropic messages. An assistant turn produced by the same model replays its own content blocks unchanged
 * (thinking and fallback blocks included: the API checks them, so the history must stay append-only); otherwise it is
 * rebuilt from the provider-neutral parts. Each tool call's result follows in its own user message, and a later user
 * message is never merged into it, so earlier requests stay an exact prefix of later ones (prompt cache).
 */
export function toAnthropicMessages(history: AssistantHistoryItem[], model: string): BetaMessageParam[] {
    const out: BetaMessageParam[] = [];
    for (const item of history) {
        if (item.role === 'user') {
            out.push({ role: 'user', content: item.text });
            continue;
        }
        const calls = item.parts.filter((p) => p.type === 'tool_call');
        const own = item.provider === 'anthropic' && item.model === model && Array.isArray(item.provider_content);
        const content: BetaContentBlockParam[] = own
            ? (item.provider_content as BetaContentBlockParam[])
            : item.parts.map((p): BetaContentBlockParam => (p.type === 'text' ? { type: 'text', text: p.text || ' ' } : { type: 'tool_use', id: p.id, name: p.name, input: p.input }));
        if (!content.length) continue;
        out.push({ role: 'assistant', content });
        if (calls.length) {
            out.push({
                role: 'user',
                content: calls.map((c) => ({
                    type: 'tool_result' as const,
                    tool_use_id: c.id,
                    content: c.result ?? 'No result.',
                    ...(c.is_error && { is_error: true }),
                })),
            });
        }
    }
    return out;
}

function partsOf(message: BetaMessage): AssistantPart[] {
    const parts: AssistantPart[] = [];
    for (const block of message.content as BetaContentBlock[]) {
        if (block.type === 'text') {
            const last = parts[parts.length - 1];
            if (last?.type === 'text') last.text += block.text;
            else parts.push({ type: 'text', text: block.text });
        } else if (block.type === 'tool_use') {
            const checked = parseAssistantToolInput(block.name, block.input);
            parts.push(
                !('error' in checked)
                    ? { type: 'tool_call', id: block.id, name: block.name, input: checked.input, status: 'pending' }
                    // Eager input streaming skips the API's own validation: a malformed input is answered as an error so Claude retries.
                    : { type: 'tool_call', id: block.id, name: block.name, input: (block.input ?? {}) as Record<string, unknown>, status: 'failed', is_error: true, result: JSON.stringify({ INVALID_JSON: JSON.stringify(block.input ?? null), error: 'error' in checked ? checked.error : '' }) },
            );
        }
    }
    return parts;
}

/**
 * One model response on the Messages API (streamed). The caller owns the loop: it runs the tool calls, asks the member
 * to approve writes, and calls again with the results — a manual loop, because approvals pause it.
 */
export async function runAnthropicTurn(req: ModelTurnRequest, cb: ModelTurnCallbacks): Promise<ModelTurnResult> {
    const client = anthropicClient(req.apiKey);
    const tools: BetaToolUnion[] = req.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.input_schema as BetaToolUnion extends { input_schema: infer S } ? S : never,
        eager_input_streaming: true,
    }));
    const fallbacks = supportsServerFallbacks(req.model);

    let attempt = 0;
    for (;;) {
        const stream = client.beta.messages.stream(
            {
                model: req.model,
                max_tokens: MAX_TOKENS,
                system: req.system,
                messages: toAnthropicMessages(req.history, req.model),
                tools,
                tool_choice: { type: 'auto' },
                // Top-level automatic caching: the stable prefix (tools, instructions, earlier turns) is read from cache.
                cache_control: { type: 'ephemeral' },
                ...(supportsEffort(req.model) && { output_config: { effort: 'medium' as const } }),
                // On a safety decline the API re-runs the request on a fallback model inside the same call.
                ...(fallbacks && { betas: [SERVER_FALLBACK_BETA], fallbacks: 'default' as const }),
            },
            { signal: req.signal },
        );
        stream.on('text', (delta) => cb.onText(delta));

        let message: BetaMessage;
        try {
            message = await stream.finalMessage();
        } catch (error) {
            // API errors (auth, rate limit, bad request…) are real failures. Anything else is an unparseable streamed tool
            // input or a dropped connection: re-issue the turn a couple of times.
            if (error instanceof Anthropic.APIError || req.signal?.aborted || attempt++ >= MAX_STREAM_RETRIES) throw error;
            cb.onReset();
            continue;
        }

        const usage = {
            input_tokens: message.usage.input_tokens ?? 0,
            output_tokens: message.usage.output_tokens ?? 0,
            cache_write_tokens: message.usage.cache_creation_input_tokens ?? 0,
            cache_read_tokens: message.usage.cache_read_input_tokens ?? 0,
        };
        const parts = partsOf(message);
        const hasCalls = parts.some((p) => p.type === 'tool_call');
        const base = { provider_content: message.content, usage };

        switch (message.stop_reason) {
            case 'tool_use':
                return { ...base, parts, stop: hasCalls ? 'tool_use' : 'end' };
            case 'end_turn':
            case 'stop_sequence':
            case 'pause_turn':
                // Tool calls are only run at stop_reason tool_use.
                return { ...base, parts: parts.filter((p) => p.type === 'text'), stop: 'end' };
            case 'max_tokens':
            case 'model_context_window_exceeded':
                // A tool input cut off here can parse as a valid partial object: never run it.
                return { ...base, parts: parts.filter((p) => p.type === 'text'), stop: 'max_tokens', stop_message: 'The answer was too long and was cut off. Ask for a shorter answer or split the request.' };
            case 'refusal':
                return { ...base, parts: parts.filter((p) => p.type === 'text'), stop: 'refusal', stop_message: 'The AI model declined this request.' };
            default:
                // schema_enforcement_failed, server_timeout, compaction…: discard the response, run nothing.
                return { provider_content: null, usage, parts: [], stop: 'failed', stop_message: `The AI model stopped unexpectedly (${message.stop_reason ?? 'unknown'}). Try again.` };
        }
    }
}
