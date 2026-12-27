import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CALENDAR_SYNC_QUEUE } from '@/core/queues/queues.constants';

export const CalendarSyncJob = { SYNC: 'sync', POLL: 'poll' } as const;

export type SyncTrigger = 'full' | 'webhook' | 'incremental';

export interface CalendarSyncJobData {
    connection_id: string;
    /** Also read provider changes (polls, webhooks, Sync now); app changes only push. */
    pull: boolean;
    /** full = first sync / Sync now (re-discovers calendars); webhook = Composio notification; incremental = app change or poll. */
    trigger: SyncTrigger;
}

/** App changes are batched this long per connection before one sync runs (debounce). */
export const PUSH_DEBOUNCE_MS = 4_000;
const RANK: Record<SyncTrigger, number> = { incremental: 0, webhook: 1, full: 2 };

/**
 * Producer of the calendar-sync queue (BullMQ on Redis). One deduplication id per connection:
 *  - `replace` + `delay` debounce: a new request replaces the waiting one and restarts its delay;
 *  - `keepLastIfActive`: while a sync of the connection runs, the latest request waits and starts when it ends, so a
 *    connection never syncs twice at once, across every API instance.
 * Requests merge before replacing (pull wins over push only, full over webhook over incremental). The database stays the
 * record (CalendarSyncRun); a lost job only delays the sync until the next poll.
 */
@Injectable()
export class CalendarSyncQueue {
    constructor(@InjectQueue(CALENDAR_SYNC_QUEUE) private readonly queue: Queue<CalendarSyncJobData>) { }

    async request(connectionId: string, opts: { pull?: boolean; trigger?: SyncTrigger; delay?: number } = {}) {
        const dedupe = `connection:${connectionId}`;
        let data: CalendarSyncJobData = { connection_id: connectionId, pull: !!opts.pull, trigger: opts.trigger ?? 'incremental' };
        const pendingId = await this.queue.getDeduplicationJobId(dedupe);
        const pending = pendingId ? await this.queue.getJob(pendingId) : null;
        if (pending && (await pending.isDelayed())) {
            data = { connection_id: connectionId, pull: data.pull || pending.data.pull, trigger: RANK[pending.data.trigger] > RANK[data.trigger] ? pending.data.trigger : data.trigger };
        }
        await this.queue.add(CalendarSyncJob.SYNC, data, {
            delay: opts.delay ?? PUSH_DEBOUNCE_MS,
            attempts: 2,
            backoff: { type: 'exponential', delay: 30_000 },
            deduplication: { id: dedupe, replace: true, keepLastIfActive: true },
        });
    }

    async requestMany(connectionIds: string[], opts: { pull?: boolean; trigger?: SyncTrigger; delay?: number } = {}) {
        for (const id of connectionIds) await this.request(id, opts);
    }

    /** The repeating poll: one job a minute across all API instances. */
    async schedulePoll(everyMs: number) {
        await this.queue.upsertJobScheduler(CalendarSyncJob.POLL, { every: everyMs }, { name: CalendarSyncJob.POLL, data: { connection_id: '', pull: true, trigger: 'incremental' }, opts: { attempts: 1 } });
    }
}
