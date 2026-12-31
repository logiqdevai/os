import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ORGANIZATION_COPY_QUEUE } from '@/core/queues/queues.constants';
import { OrganizationCopyService } from './organization-copy.service';

/** Worker of the organization-copy queue (01 §149): one copy at a time, each one heavy. */
@Processor(ORGANIZATION_COPY_QUEUE, { concurrency: 1 })
export class OrganizationCopyProcessor extends WorkerHost {
    private readonly logger = new Logger(OrganizationCopyProcessor.name);

    constructor(private readonly copy: OrganizationCopyService) {
        super();
    }

    process(job: Job<{ job_id: string }>): Promise<string> {
        return this.copy.run(job.data.job_id);
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job<{ job_id: string }> | undefined, error: Error) {
        this.logger.error(`organization copy ${job?.data.job_id ?? '?'} failed: ${error.message}`);
    }
}
