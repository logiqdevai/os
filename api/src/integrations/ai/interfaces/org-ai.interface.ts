/** Providers whose usage is priced (models.dev provider ids, plus TypeSafe's local rate card). */
export type PricedAiProvider = 'openai' | 'anthropic' | 'typesafe';

export type OrgAiProvider = 'openai' | 'anthropic';

/** The organization's own AI connection (01 §157, BYOK). Secrets never leave the integration layer. */
export interface OrgAiConnection {
    id: string;
    provider: OrgAiProvider;
    model: string;
    /** The assistant's model for hard requests (smart routing); equal to `model` when the connection never switches. */
    strong_model: string;
    /** OpenAI only (Anthropic has no embeddings API). */
    embedding_model: string;
    apiKey: string;
    /** OpenAI only: proxy / Azure base URL, organization and project headers from the connection config. */
    baseUrl?: string;
    openaiOrganization?: string;
    openaiProject?: string;
    usage_limits: { monthly_spend_limit_usd?: number | null } | null;
}

export type OrgAiUnavailableReason = 'ai_not_configured' | 'ai_provider_error' | 'ai_spend_limit_reached';

export type OrgAiTextResult =
    | { available: true; text: string; model: string; provider: OrgAiProvider; input_tokens: number | null; output_tokens: number | null; cost: number | null; latency_ms: number }
    | { available: false; reason: OrgAiUnavailableReason; message: string };

export type OrgAiEmbedResult =
    | { available: true; vectors: number[][]; model: string; input_tokens: number | null }
    | { available: false; reason: OrgAiUnavailableReason; message: string };
