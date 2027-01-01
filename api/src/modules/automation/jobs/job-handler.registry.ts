import { Injectable } from '@nestjs/common';
import { JobHandler } from './interfaces/job-handler.interface';

/**
 * 20 §7 — module-owned scheduled job handlers. A module registers its handler once (in `onModuleInit`) and then
 * creates a `ScheduledJob` row (or calls `SchedulerService.ensureJob`) — the engine schedules, runs, retries and logs it.
 */
@Injectable()
export class JobHandlerRegistry {
    private readonly handlers = new Map<string, JobHandler>();

    register(handler: JobHandler) {
        this.handlers.set(handler.key, handler);
    }

    get(key: string) {
        return this.handlers.get(key);
    }

    list() {
        return [...this.handlers.values()].map(({ run: _run, ...rest }) => rest);
    }
}
