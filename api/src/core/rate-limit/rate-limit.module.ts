import { ExecutionContext, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, ThrottlerOptions } from '@nestjs/throttler';
import { RedisService } from '@/core/databases/redis/redis.service';
import { RedisThrottlerStorage } from './rate-limit.storage';
import { normalizePath, TIER_LIMITS, tierFor, trackerFor } from './rate-limit.tiers';
import { RateLimitTier } from './interfaces/rate-limit.interface';

type HttpRequest = { url?: string; originalUrl?: string; ip?: string; headers?: Record<string, unknown> };

const requestOf = (context: ExecutionContext): HttpRequest | null => (context.getType() === 'http' ? context.switchToHttp().getRequest<HttpRequest>() : null);

/** One named throttler per tier; each only counts the requests of its own tier. */
const throttlers: ThrottlerOptions[] = (Object.keys(TIER_LIMITS) as RateLimitTier[]).map((tier) => ({
    name: tier,
    limit: TIER_LIMITS[tier].limit,
    ttl: TIER_LIMITS[tier].ttl,
    skipIf: (context: ExecutionContext) => {
        const req = requestOf(context);
        return !req || tierFor(normalizePath(req.originalUrl ?? req.url)) !== tier;
    },
    getTracker: (req: Record<string, any>) => trackerFor(req as HttpRequest, tier),
}));

/**
 * Global HTTP rate limits (Redis-backed) for every endpoint, by tier: auth, public, webhooks, MCP, expensive
 * (exports / PDF / AI) and everything else. See `rate-limit.tiers.ts`. API keys also have their own per-key limit.
 */
@Module({
    imports: [
        ThrottlerModule.forRootAsync({
            inject: [RedisService],
            useFactory: (redis: RedisService) => ({
                throttlers,
                storage: new RedisThrottlerStorage(redis),
                errorMessage: 'Too many requests. Wait a moment and try again.',
            }),
        }),
    ],
    providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule { }
