import { AiTokenUsage, ModelPrice, PriceSnapshot } from './interfaces/model-pricing.interface';

/**
 * Rate cards of providers models.dev does not list. TypeSafe Jev bills input only ($42 per billion tokens, output free):
 * https://docs.typesafe.ai/models
 */
export const LOCAL_RATE_CARDS: Record<string, Record<string, ModelPrice>> = {
    typesafe: Object.fromEntries(['jev-1.16.0', 'jev-1.14.0', 'jev-1.13.0', 'jev-latest', 'jev-preview'].map((m) => [m, { input: 0.042, output: 0 }])),
};

/** `gpt-4o-2024-11-20` / `claude-haiku-5-5-20261007` → the undated model id, for lookups of pinned snapshots. */
export const DATE_SUFFIX = /-(\d{4}-\d{2}-\d{2}|\d{8})$/;

/**
 * The model prices of this process, read by every AI call path (OrgAiService is also created outside Nest's injector, by
 * the structured-output and TypeSafe helpers). ModelPricingService keeps it loaded and up to date.
 */
export class ModelPriceBook {
    snapshot: PriceSnapshot | null = null;

    /** When the prices were last downloaded (null before the first successful download). */
    get updatedAt(): Date | null {
        return this.snapshot ? new Date(this.snapshot.fetched_at) : null;
    }

    /** Price of a model, or null when unknown. `provider` is the models.dev provider id (openai, anthropic, google …). */
    price(provider: string, model: string): ModelPrice | null {
        const id = model.trim();
        for (const source of [LOCAL_RATE_CARDS[provider], this.snapshot?.providers[provider]]) {
            if (!source) continue;
            const found = source[id] ?? source[id.replace(DATE_SUFFIX, '')];
            if (found) return found;
        }
        return null;
    }

    /** Every priced model of a provider (for model pickers): id → price. */
    models(provider: string): Record<string, ModelPrice> {
        return { ...(this.snapshot?.providers[provider] ?? {}), ...(LOCAL_RATE_CARDS[provider] ?? {}) };
    }

    /**
     * Estimated cost of one request in millionths of USD, or null when the model's price is unknown. Uses the model's own
     * cache rates (input price when the catalog has none) and its long-prompt tier when the prompt is over the tier size.
     */
    costMicros(provider: string, model: string, usage: AiTokenUsage): number | null {
        const base = this.price(provider, model);
        if (!base) return null;
        const cacheWrite = usage.cache_write_tokens ?? 0;
        const cacheRead = usage.cache_read_tokens ?? 0;
        const prompt = usage.input_tokens + cacheWrite + cacheRead;
        const tier = [...(base.tiers ?? [])].sort((a, b) => b.above - a.above).find((t) => prompt > t.above);
        const rate = tier ?? base;
        // USD per 1M tokens × tokens = micro-USD.
        const micros =
            usage.input_tokens * rate.input +
            cacheWrite * (rate.cache_write ?? rate.input) +
            cacheRead * (rate.cache_read ?? rate.input) +
            usage.output_tokens * rate.output;
        return Math.round(micros);
    }
}
