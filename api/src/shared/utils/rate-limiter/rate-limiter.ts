/** Tiny fixed-window rate limiter for public token endpoints (per process). */
export class RateLimiter {
    private readonly hits = new Map<string, { count: number; reset: number }>();

    constructor(private readonly limit: number, private readonly windowMs: number) { }

    allow(key: string) {
        const now = Date.now();
        const entry = this.hits.get(key);
        if (!entry || entry.reset < now) {
            this.hits.set(key, { count: 1, reset: now + this.windowMs });
            if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
            return true;
        }
        entry.count += 1;
        return entry.count <= this.limit;
    }
}
