import { ModelToolInputParser, ModelTurnToolCallPart } from '../interfaces/model-turn.interface';

const acceptObject: ModelToolInputParser = (_name, input) => {
    const value = input ?? {};
    return typeof value === 'object' && !Array.isArray(value) ? { ok: true, input: value as Record<string, unknown> } : { ok: false, error: 'The tool input must be a JSON object.' };
};

/** A provider's tool call → neutral part. An input the parser rejects is answered as an error, so the model retries. */
export function toToolCallPart(id: string, name: string, input: unknown, parse: ModelToolInputParser = acceptObject): ModelTurnToolCallPart {
    const checked = parse(name, input);
    if ('error' in checked) {
        return { type: 'tool_call', id, name, input: (input ?? {}) as Record<string, unknown>, status: 'failed', is_error: true, result: JSON.stringify({ INVALID_JSON: JSON.stringify(input ?? null), error: checked.error }) };
    }
    return { type: 'tool_call', id, name, input: checked.input, status: 'pending' };
}
