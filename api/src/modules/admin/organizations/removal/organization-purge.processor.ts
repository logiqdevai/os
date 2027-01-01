import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ORGANIZATION_PURGE_QUEUE } from '@/core/queues/queues.constants';
import { OrganizationPurgeJob } from './organization-removal.constants';
import { OrganizationRemovalService } from './organization-removal.service';
import { OrganizationPurgeJobData } from './interfaces/organization-removal.interface';

/**
 * Worker of removed organizations (01 §103): deletes the stored files of one right after removal (retried with
 * backoff on storage errors), and every hour erases the ones whose grace period has ended.
 */
@Processor(ORGANIZATION_PURGE_QUEUE, { concurrency: 2 })
export class OrganizationPurgeProcessor extends WorkerHost {
    private readonly logger = new Logger(OrganizationPurgeProcessor.name);

    constructor(private readonly removal: OrganizationRemovalService) {
        super();
    }

    process(job: Job<OrganizationPurgeJobData>): Promise<number> {
        if (job.name === OrganizationPurgeJob.SWEEP) return this.removal.sweep();
        if (!job.data.organization_id) throw new Error(`${job.name} job without organization_id`);
        return this.removal.purgeFiles(job.data.organization_id);
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job<OrganizationPurgeJobData> | undefined, error: Error) {
        this.logger.error(`${job?.name ?? 'purge'} job of organization ${job?.data.organization_id ?? '-'} failed (attempt ${job?.attemptsMade ?? '?'}): ${error.message}`);
    }
}
