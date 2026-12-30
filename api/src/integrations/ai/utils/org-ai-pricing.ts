/**
 * List prices (USD per 1M tokens) of the models organizations use on their own keys, for the usage view and the monthly
 * spend limit (IntegrationConnection.usage_limits.monthly_spend_limit_usd). Unknown models cost null: usage is still
 * counted in tokens. Anthropic prices: https://platform.claude.com/docs/en/about-claude/pricing (cached 2026-12-10).
 */
type Price = { input: number; output: number; /** Higher rate card when one request's prompt is longer than `above` tokens. */ long?: { above: number; input: number; output: number } };
/** Providers with a rate card: the two text AIs and the TypeSafe classifier. */
export type PricedAiProvider = 'openai' | 'anthropic' | 'typesafe';

const PRICES: Record<PricedAiProvider, Record<string, Price>> = {
    // TypeSafe Jev bills input only ($42 per billion tokens; output is free). https://docs.typesafe.ai/models
    typesafe: {
        'jev-1.16.0': { input: 0.042, output: 0 },
        'jev-1.14.0': { input: 0.042, output: 0 },
        'jev-1.13.0': { input: 0.042, output: 0 },
        'jev-latest': { input: 0.042, output: 0 },
        'jev-preview': { input: 0.042, output: 0 },
    },
    openai: {
        'chat-latest': { input: 5, output: 30 },
        'gpt-5.4-mini': { input: 0.75, output: 4.5 },
        'gpt-5-mini': { input: 0.25, output: 2 },
        'gpt-4.1': { input: 2, output: 8 },
        'gpt-4.1-mini': { input: 0.4, output: 1.6 },
        'gpt-4o': { input: 2.5, output: 10 },
        'gpt-4o-mini': { input: 0.15, output: 0.6 },
    },
    anthropic: {
        'claude-fable-5-2': { input: 8, output: 40 },
        'claude-fable-5-1': { input: 10, output: 50 },
        'claude-fable-5': { input: 10, output: 50 },
        'claude-opus-5-6': { input: 4, output: 20 },
        'claude-opus-5-5': { input: 4, output: 20 },
        'claude-opus-5': { input: 5, output: 25 },
        'claude-opus-4-8': { input: 5, output: 25 },
        'claude-opus-4-7': { input: 5, output: 25 },
        'claude-opus-4-6': { input: 5, output: 25 },
        'claude-sonnet-5-6': { input: 2, output: 10 },
        'claude-sonnet-5-5': { input: 2, output: 10 },
        'claude-sonnet-5': { input: 2, output: 10 },
        'claude-sonnet-4-6': { input: 3, output: 15 },
        'claude-haiku-5-5': { input: 0.1, output: 0.5, long: { above: 100_000, input: 0.5, output: 2.5 } },
        'claude-haiku-4-5': { input: 1, output: 5 },
    },
};

export interface OrgAiTokenUsage {
    input_tokens: number;
    output_tokens: number;
    /** Anthropic prompt caching: tokens written to / read from the cache (billed at 1.25× / 0.1× the input price). */
    cache_write_tokens?: number;
    cache_read_tokens?: number;
}

/** Estimated cost in millionths of USD, or null when the model's price is unknown. */
export function costMicros(provider: PricedAiProvider, model: string, usage: OrgAiTokenUsage): number | null {
    const base = PRICES[provider][model];
    if (!base) return null;
    const prompt = usage.input_tokens + (usage.cache_write_tokens ?? 0) + (usage.cache_read_tokens ?? 0);
    const price = base.long && prompt > base.long.above ? base.long : base;
    // USD per 1M tokens × tokens = micro-USD.
    const micros =
        usage.input_tokens * price.input +
        (usage.cache_write_tokens ?? 0) * price.input * 1.25 +
        (usage.cache_read_tokens ?? 0) * price.input * 0.1 +
        usage.output_tokens * price.output;
    return Math.round(micros);
}
