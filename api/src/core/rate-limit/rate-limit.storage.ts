import { Injectable } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { RedisService } from '@/core/databases/redis/redis.service';

/**
 * Fixed-window throttler storage in Redis, so limits hold across API instances. Falls back to an in-process
 * counter when Redis is unavailable (a limit per instance is still better than none).
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
    private readonly local = new Map<string, { window: number; count: number }>();

    constructor(private readonly redis: RedisService) { }

    async increment(key: string, ttl: number, limit: number, _blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
        const windowSeconds = Math.max(1, Math.ceil(ttl / 1000));
        const now = Date.now();
        const window = Math.floor(now / 1000 / windowSeconds);
        const storeKey = `ratelimit:http:${throttlerName}:${key}:${window}`;

        let count = await this.redis.hit(storeKey, windowSeconds);
        if (count === null) {
            const hit = this.local.get(storeKey);
            count = hit && hit.window === window ? hit.count + 1 : 1;
            this.local.set(storeKey, { window, count });
            if (this.local.size > 50_000) this.local.clear();
        }

        const timeToExpire = Math.max(1, (window + 1) * windowSeconds - Math.floor(now / 1000));
        const isBlocked = count > limit;
        return { totalHits: count, timeToExpire, isBlocked, timeToBlockExpire: isBlocked ? timeToExpire : 0 };
    }
}
