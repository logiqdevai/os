import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ModuleKey, OrganizationStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ORGANIZATION_FILES_PURGE_QUEUE } from '@/core/queues/queues.constants';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { StorageService } from '@/modules/files/storage/storage.service';

/** 01 §103 — days the database rows of a removed organization are kept before they may be erased. */
export const DELETION_GRACE_DAYS = 30;

/** Every storage folder an organization's files live under (documents, imports, exports, logos). */
export const organizationStoragePrefixes = (organizationId: string) => [`org/${organizationId}/`, `organizations/${organizationId}/`];

export interface OrganizationRemoved {
    id: string;
    status: OrganizationStatus;
    deleted_at: Date;
    deletion_scheduled_at: Date;
}

/**
 * Removes an organization (01 §103) for every member at once, used by "Remove organization" and by account deletion
 * when the person is its only member. Its rows are hidden at once (`deleted_at`), its stored files (Google Cloud
 * Storage, or local disk in development) are deleted by a background job, with retries.
 */
@Injectable()
export class OrganizationRemovalService {
    private readonly logger = new Logger(OrganizationRemovalService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly storage: StorageService,
        @InjectQueue(ORGANIZATION_FILES_PURGE_QUEUE) private readonly queue: Queue<{ organization_id: string }>,
    ) {}

    /** `ctx` is the caller inside the organization; `reason` lands in the audit entry (e.g. "account_deleted"). */
    async remove(ctx: OrgContext, reason: 'removed' | 'account_deleted' = 'removed'): Promise<OrganizationRemoved> {
        const now = new Date();
        const scheduled = new Date(now.getTime() + DELETION_GRACE_DAYS * 24 * 3600 * 1000);
        const before = await this.prisma.organization.findUniqueOrThrow({ where: { id: ctx.organization_id }, select: { display_name: true, status: true } });
        await this.prisma.$transaction([
            this.prisma.organization.update({
                where: { id: ctx.organization_id },
                data: { status: OrganizationStatus.PENDING_DELETION, deletion_requested_at: now, deletion_scheduled_at: scheduled, deleted_at: now },
            }),
            // New sessions of its members open in another organization.
            this.prisma.user.updateMany({ where: { default_organization_id: ctx.organization_id }, data: { default_organization_id: null } }),
        ]);
        await this.authorization.invalidate(ctx.organization_id);
        await this.audit.record(ctx, 'organization.deletion_requested', {
            resource_type: 'organization', resource_id: ctx.organization_id,
            metadata: { display_name: before.display_name, previous_status: before.status, reason, files_deleted: true, deletion_scheduled_at: scheduled.toISOString() },
        });
        this.events.publish(ctx, {
            event_key: 'organizations.organization.deletion_requested', module: ModuleKey.ADMINISTRATION, entity_kind: 'organization', entity_id: ctx.organization_id,
            payload: { deletion_scheduled_at: scheduled.toISOString(), reason },
        });
        await this.queue.add('purge', { organization_id: ctx.organization_id }, { jobId: `purge-${ctx.organization_id}`, attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true });
        return { id: ctx.organization_id, status: OrganizationStatus.PENDING_DELETION, deleted_at: now, deletion_scheduled_at: scheduled };
    }

    /** Deletes every stored file of a removed organization. Refuses an organization that is not removed. */
    async purgeFiles(organizationId: string): Promise<number> {
        const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { deleted_at: true } });
        if (org && !org.deleted_at) {
            this.logger.warn(`purge of ${organizationId} skipped: the organization is not removed`);
            return 0;
        }
        let count = 0;
        for (const prefix of organizationStoragePrefixes(organizationId)) count += await this.storage.deletePrefix(prefix);
        this.logger.log(`removed organization ${organizationId}: ${count} stored files deleted`);
        return count;
    }
}
