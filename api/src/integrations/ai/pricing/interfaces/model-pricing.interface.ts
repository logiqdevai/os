/** USD per 1M tokens. `tiers`: higher rates once one request's prompt is longer than `above` tokens. */
export interface ModelPrice {
    input: number;
    output: number;
    cache_read?: number;
    cache_write?: number;
    tiers?: { above: number; input: number; output: number; cache_read?: number; cache_write?: number }[];
}

export interface AiTokenUsage {
    input_tokens: number;
    output_tokens: number;
    /** Prompt caching: tokens written to / read from the provider's cache. */
    cache_write_tokens?: number;
    cache_read_tokens?: number;
}

export interface PriceSnapshot {
    fetched_at: string;
    /** models.dev provider id → model id → price. */
    providers: Record<string, Record<string, ModelPrice>>;
}
