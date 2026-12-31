import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ORGANIZATION_FILES_PURGE_QUEUE } from '@/core/queues/queues.constants';
import { OrganizationRemovalService } from './organization-removal.service';

/** Worker that deletes the stored files of a removed organization (01 §103). Retried with backoff on storage errors. */
@Processor(ORGANIZATION_FILES_PURGE_QUEUE, { concurrency: 2 })
export class OrganizationFilesPurgeProcessor extends WorkerHost {
    private readonly logger = new Logger(OrganizationFilesPurgeProcessor.name);

    constructor(private readonly removal: OrganizationRemovalService) {
        super();
    }

    process(job: Job<{ organization_id: string }>): Promise<number> {
        return this.removal.purgeFiles(job.data.organization_id);
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job<{ organization_id: string }> | undefined, error: Error) {
        this.logger.error(`file purge of organization ${job?.data.organization_id ?? '?'} failed (attempt ${job?.attemptsMade ?? '?'}): ${error.message}`);
    }
}
