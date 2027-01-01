/**
 * Request tiers for the global rate limit. Each request belongs to exactly one tier, decided from its path,
 * so new endpoints are covered without per-controller decorators.
 */
export type RateLimitTier = 'auth' | 'public' | 'webhook' | 'mcp' | 'expensive' | 'default';

export interface TierLimit {
    /** Requests allowed per window. */
    limit: number;
    /** Window length in milliseconds. */
    ttl: number;
    /** `ip`: always per client address; `credential`: per bearer token / API key when one is sent, else per address. */
    tracker: 'ip' | 'credential';
}
