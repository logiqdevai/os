import { createHash } from 'crypto';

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

const MINUTE = 60_000;

export const TIER_LIMITS: Record<RateLimitTier, TierLimit> = {
    // Sign-in, sign-up, password reset, MFA, invitations. The services add per-email / per-user limits on top.
    auth: { limit: 20, ttl: MINUTE, tracker: 'ip' },
    // Unauthenticated public surfaces: booking links, forms, proposals, signing, widget, portal, public files, knowledge base.
    public: { limit: 120, ttl: MINUTE, tracker: 'ip' },
    // Machine callers (payment / email / SMS providers, automation hooks, calendar feed fetchers) often share addresses.
    webhook: { limit: 600, ttl: MINUTE, tracker: 'ip' },
    mcp: { limit: 300, ttl: MINUTE, tracker: 'credential' },
    // Exports, PDF rendering and AI calls.
    expensive: { limit: 30, ttl: MINUTE, tracker: 'credential' },
    default: { limit: 1200, ttl: MINUTE, tracker: 'credential' },
};

const AUTH_PATHS = [
    /^\/auth\/email\/(login|register)$/,
    /^\/auth\/(forgot|reset)-password$/,
    /^\/auth\/mfa\/(verify|totp\/confirm|disable|recovery-codes)$/,
    /^\/auth\/invitations(\/|$)/,
    /^\/auth\/me\/password$/,
];
const WEBHOOK_PATHS = [/^\/webhooks\//, /^\/automation\/hooks\//, /^\/messaging\/hooks(\/|$)/, /^\/support\/email\//, /^\/calendar\/feed\//];
const PUBLIC_PATHS = [/^\/public\//, /^\/support\/widget\//, /^\/files\/public\//, /^\/portal\/(?!admin(\/|$))/, /^\/help\//, /^\/guide(\/|$)/];
const EXPENSIVE_PATHS = [/(^|\/)exports?(\/|$)/, /(^|\/)[\w.-]*pdf$/, /(^|\/)ai(\/|$)/, /^\/assistant\/conversations\/[^/]+\/(messages|approvals)$/];

/** Path without query string and without the `/api` prefix some proxies keep. */
export function normalizePath(url: string | undefined): string {
    const path = (url ?? '/').split('?')[0] || '/';
    return path.startsWith('/api/') ? path.slice(4) : path;
}

export function tierFor(path: string): RateLimitTier | null {
    if (path === '/health' || path.startsWith('/health/')) return null;
    if (path === '/mcp' || path.startsWith('/mcp/')) return 'mcp';
    if (AUTH_PATHS.some((r) => r.test(path))) return 'auth';
    if (WEBHOOK_PATHS.some((r) => r.test(path))) return 'webhook';
    if (PUBLIC_PATHS.some((r) => r.test(path))) return 'public';
    if (EXPENSIVE_PATHS.some((r) => r.test(path))) return 'expensive';
    return 'default';
}

/** Rate-limit key for a request: the credential's hash when the tier tracks credentials and one is sent, else the IP. */
export function trackerFor(req: { ip?: string; headers?: Record<string, unknown> }, tier: RateLimitTier): string {
    const ip = req.ip ?? 'unknown';
    if (TIER_LIMITS[tier].tracker === 'credential') {
        const auth = req.headers?.['authorization'];
        const apiKey = req.headers?.['x-api-key'];
        const token = typeof apiKey === 'string' && apiKey ? apiKey : typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
        if (token) return `cred:${createHash('sha256').update(token).digest('hex').slice(0, 32)}`;
    }
    return `ip:${ip}`;
}
