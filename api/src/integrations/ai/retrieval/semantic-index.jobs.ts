import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { SemanticIndexService } from './semantic-index.service';

/**
 * Keeps the AI knowledge index complete: shortly after start and then every 5 minutes, backfills Docs pages and
 * help-center articles that are not indexed yet, re-embeds them after an OpenAI connection is added or its embedding
 * model changes, and removes entries of sources that left the index. Idempotent; edits are indexed at once by events.
 */
@Injectable()
export class SemanticIndexJobs implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(SemanticIndexJobs.name);
    private startup: NodeJS.Timeout | null = null;

    constructor(private readonly index: SemanticIndexService) { }

    onApplicationBootstrap() {
        this.startup = setTimeout(() => void this.run(), 60_000);
    }

    onModuleDestroy() {
        if (this.startup) clearTimeout(this.startup);
    }

    @Interval('semantic-index-sweep', 300_000)
    async run() {
        try {
            await this.index.sweep();
        } catch (error) {
            this.logger.warn(`semantic index sweep failed: ${(error as Error).message}`);
        }
    }
}
