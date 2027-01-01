import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { CALENDAR_SYNC_QUEUE } from '@/core/queues/queues.constants';
import { CalendarSyncService } from './calendar-sync.service';
import { CalendarSyncJob, CalendarSyncQueue } from './calendar-sync.queue';
import { CalendarSyncJobData } from './interfaces/calendar-sync.interface';

/** Connections syncing in parallel per API instance (one connection never runs twice: see CalendarSyncQueue). */
const CONCURRENCY = 3;
const POLL_EVERY_MS = 60_000;

/**
 * Worker of the calendar-sync queue (19 §7).
 *  - poll (every minute): connections not synced for 5 minutes get a pull job.
 *  - sync: one connection, pull and / or push (CalendarSyncService.syncConnection records the CalendarSyncRun).
 * A sync that throws (database / Redis trouble, not provider errors, which are recorded on the run) is retried once.
 */
@Processor(CALENDAR_SYNC_QUEUE, { concurrency: CONCURRENCY, lockDuration: 120_000 })
export class CalendarSyncProcessor extends WorkerHost implements OnApplicationBootstrap {
    private readonly logger = new Logger(CalendarSyncProcessor.name);

    constructor(
        private readonly sync: CalendarSyncService,
        private readonly queue: CalendarSyncQueue,
    ) {
        super();
    }

    async onApplicationBootstrap() {
        await this.queue.schedulePoll(POLL_EVERY_MS);
    }

    async process(job: Job<CalendarSyncJobData>): Promise<string> {
        switch (job.name) {
            case CalendarSyncJob.POLL: {
                const due = await this.sync.dueForPoll();
                await this.queue.requestMany(due, { pull: true, delay: 0 });
                return `queued:${due.length}`;
            }
            case CalendarSyncJob.SYNC: {
                const run = await this.sync.syncConnection(job.data.connection_id, { pull: job.data.pull, trigger: job.data.trigger, discover: job.data.trigger === 'full' });
                return run ? `${run.status.toLowerCase()}:${run.id}` : 'skipped';
            }
            default:
                this.logger.warn(`Unknown calendar sync job "${job.name}"`);
                return 'unknown';
        }
    }
}
