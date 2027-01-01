import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { RedisService } from '@/core/databases/redis/redis.service';
import { ModelPrice, PriceSnapshot } from './interfaces/model-pricing.interface';
import { ModelPriceBook } from './model-price-book';

/** Open, community-maintained catalog of model prices and limits for 300+ providers (https://models.dev). */
const SOURCE_URL = 'https://models.dev/api.json';
/** How often the catalog is downloaded again. */
const REFRESH_MS = 6 * 60 * 60 * 1000;
/** Retry delay after a failed download (no snapshot yet, or models.dev unreachable). */
const RETRY_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;
/** Last good snapshot, shared by every API instance and kept across restarts and models.dev outages. */
const REDIS_KEY = 'ai:model-prices:v1';
const REDIS_TTL_SECONDS = 60 * 24 * 60 * 60;

export const modelPrices = new ModelPriceBook();

/**
 * Live model prices for every AI feature: the usage view, the monthly spend limits and anything else that needs to know
 * what a model costs. Prices come from models.dev and refresh every 6 hours into `modelPrices`; lookups are synchronous
 * (in memory). A model without a known price costs null, and its usage is still counted in tokens.
 */
@Injectable()
export class ModelPricingService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(ModelPricingService.name);
    private timer: NodeJS.Timeout | null = null;
    private refreshing: Promise<void> | null = null;

    constructor(private readonly redis: RedisService) { }

    async onModuleInit() {
        modelPrices.snapshot ??= await this.redis.get<PriceSnapshot>(REDIS_KEY);
        const age = modelPrices.snapshot ? Date.now() - Date.parse(modelPrices.snapshot.fetched_at) : Infinity;
        // Boot never waits for models.dev: a fresh snapshot is used as is, an old or missing one refreshes in the background.
        if (age >= REFRESH_MS) void this.refresh();
        this.schedule(age >= REFRESH_MS ? REFRESH_MS : REFRESH_MS - age);
    }

    onModuleDestroy() {
        if (this.timer) clearTimeout(this.timer);
    }

    /** The price book (lookups and cost estimates). */
    get book(): ModelPriceBook {
        return modelPrices;
    }

    /** Download the catalog now (also runs every 6 hours). Concurrent calls share one download. */
    refresh(): Promise<void> {
        this.refreshing ??= this.download().finally(() => (this.refreshing = null));
        return this.refreshing;
    }

    private async download() {
        try {
            const res = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: 'application/json' } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const providers = parseCatalog(await res.json());
            const count = Object.values(providers).reduce((n, m) => n + Object.keys(m).length, 0);
            // A broken or empty catalog never replaces a good snapshot.
            if (count < 100) throw new Error(`only ${count} priced models in the catalog`);
            modelPrices.snapshot = { fetched_at: new Date().toISOString(), providers };
            await this.redis.set(REDIS_KEY, modelPrices.snapshot, REDIS_TTL_SECONDS);
            this.logger.log(`Model prices updated: ${count} models from models.dev`);
        } catch (error) {
            this.logger.warn(`Could not update model prices from models.dev (${(error as Error).message}); ${modelPrices.snapshot ? `keeping the snapshot of ${modelPrices.snapshot.fetched_at}` : 'no prices yet, retrying'}`);
            if (!modelPrices.snapshot) this.schedule(RETRY_MS);
        }
    }

    private schedule(ms: number) {
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            void this.refresh().finally(() => this.schedule(REFRESH_MS));
        }, ms);
        this.timer.unref?.();
    }
}

/** models.dev api.json → provider → model → price (models without a numeric input price are left out). */
export function parseCatalog(raw: unknown): Record<string, Record<string, ModelPrice>> {
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
    const out: Record<string, Record<string, ModelPrice>> = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [providerId, provider] of Object.entries(raw as Record<string, { models?: Record<string, { cost?: Record<string, unknown> }> }>)) {
        const models: Record<string, ModelPrice> = {};
        for (const [modelId, model] of Object.entries(provider?.models ?? {})) {
            const c = model?.cost;
            const input = num(c?.input);
            if (!c || input === undefined) continue;
            const tiers: NonNullable<ModelPrice['tiers']> = [];
            for (const t of (Array.isArray(c.tiers) ? c.tiers : []) as { tier?: { type?: string; size?: unknown }; input?: unknown; output?: unknown; cache_read?: unknown; cache_write?: unknown }[]) {
                // Only context-size tiers exist in the catalog today; other kinds are skipped rather than misapplied.
                const above = t.tier?.type === 'context' ? num(t.tier.size) : undefined;
                const tierInput = num(t.input);
                const tierOutput = num(t.output);
                if (above === undefined || tierInput === undefined || tierOutput === undefined) continue;
                tiers.push({ above, input: tierInput, output: tierOutput, cache_read: num(t.cache_read), cache_write: num(t.cache_write) });
            }
            models[modelId] = {
                input,
                output: num(c.output) ?? 0,
                ...(num(c.cache_read) !== undefined && { cache_read: num(c.cache_read) }),
                ...(num(c.cache_write) !== undefined && { cache_write: num(c.cache_write) }),
                ...(tiers.length && { tiers }),
            };
        }
        if (Object.keys(models).length) out[providerId] = models;
    }
    return out;
}
