import Anthropic from '@anthropic-ai/sdk';

/** Anthropic client on an organization's own key (never an .env key). Created per call; the SDK retries 429 / 5xx twice. */
export function anthropicClient(apiKey: string) {
    return new Anthropic({ apiKey, timeout: 10 * 60 * 1000 });
}

/**
 * Models that accept server-side refusal fallbacks (`fallbacks: "default"` with the `server-side-fallback-2026-07-01` beta):
 * Claude Fable 5.x and Opus 5.x, Sonnet 5.5 / 5.6. Other models (Haiku, 4.x) would reject the parameter.
 */
export function supportsServerFallbacks(model: string) {
    return /^claude-(fable-5|mythos-5|opus-5|sonnet-5-[56])/.test(model);
}

export const SERVER_FALLBACK_BETA = 'server-side-fallback-2026-07-01';
