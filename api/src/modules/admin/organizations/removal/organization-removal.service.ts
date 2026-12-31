import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ModuleKey, OrganizationStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ORGANIZATION_PURGE_QUEUE } from '@/core/queues/queues.constants';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { StorageService } from '@/modules/files/storage/storage.service';
import { findSchemaPath, readSchema } from '@/shared/prisma-schema/schema-model';

/** 01 §103 — days the database rows of a removed organization are kept before the purge erases them. */
export const DELETION_GRACE_DAYS = 7;

/** How often the purge looks for removed organizations whose grace period has ended. */
const SWEEP_EVERY_MS = 60 * 60 * 1000;

export enum OrganizationPurgeJob {
    /** Delete the stored files of one removed organization (right after removal). */
    FILES = 'files',
    /** Erase every removed organization whose `deletion_scheduled_at` has passed (repeats every hour). */
    SWEEP = 'sweep',
}

export interface OrganizationPurgeJobData {
    organization_id?: string;
}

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
 * when the person is its only member. Its rows are hidden at once (`deleted_at`) and its stored files (Google Cloud
 * Storage, or local disk in development) are deleted by a background job, with retries. After DELETION_GRACE_DAYS
 * the hourly sweep erases the organization row; foreign keys cascade to all its data, and the few tables that keep
 * `organization_id` without a foreign key are cleared first.
 */
@Injectable()
export class OrganizationRemovalService implements OnApplicationBootstrap {
    private readonly logger = new Logger(OrganizationRemovalService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly storage: StorageService,
        @InjectQueue(ORGANIZATION_PURGE_QUEUE) private readonly queue: Queue<OrganizationPurgeJobData>,
    ) {}

    /** Registers the hourly sweep once across all API instances (a BullMQ job scheduler is idempotent). */
    async onApplicationBootstrap() {
        await this.queue.upsertJobScheduler(OrganizationPurgeJob.SWEEP, { every: SWEEP_EVERY_MS }, { name: OrganizationPurgeJob.SWEEP, data: {}, opts: { attempts: 1, removeOnComplete: true, removeOnFail: 50 } });
    }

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
        await this.queue.add(OrganizationPurgeJob.FILES, { organization_id: ctx.organization_id }, { jobId: `files-${ctx.organization_id}`, attempts: 5, backoff: { type: 'exponential', delay: 30_000 }, removeOnComplete: true });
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

    /**
     * Erases every removed organization whose grace period has ended: its files once more (anything uploaded late),
     * the rows of tables that hold `organization_id` without a foreign key, then the organization row, which cascades
     * to everything else. One failure is logged and retried at the next sweep; the others still go.
     */
    async sweep(now = new Date()): Promise<number> {
        const due = await this.prisma.organization.findMany({
            where: { status: OrganizationStatus.PENDING_DELETION, deleted_at: { not: null }, deletion_scheduled_at: { lte: now } },
            select: { id: true, display_name: true, deleted_at: true },
        });
        let erased = 0;
        for (const org of due) {
            try {
                await this.erase(org.id);
                await this.audit.record(null, 'organization.purged', { resource_type: 'organization', resource_id: org.id, metadata: { display_name: org.display_name, removed_at: org.deleted_at?.toISOString() } });
                erased++;
            } catch (error) {
                this.logger.error(`erasing removed organization ${org.id} failed: ${(error as Error).message}`);
            }
        }
        if (due.length) this.logger.log(`organization purge: ${erased} of ${due.length} removed organizations erased`);
        return erased;
    }

    /** Erases one removed organization for good. Refuses one that is not removed. */
    async erase(organizationId: string): Promise<void> {
        const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { deleted_at: true } });
        if (!org) return;
        if (!org.deleted_at) throw new Error(`organization ${organizationId} is not removed`);
        await this.purgeFiles(organizationId);
        await this.prisma.$transaction(
            [
                ...this.unlinkedTables().map((table) => this.prisma.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "organization_id" = $1`, organizationId)),
                this.prisma.organization.delete({ where: { id: organizationId } }),
            ],
        );
        await this.authorization.invalidate(organizationId);
    }

    private unlinked?: string[];

    /** Tables with an `organization_id` column but no foreign key to organizations (plain-id references), read from the schema. */
    private unlinkedTables(): string[] {
        if (this.unlinked) return this.unlinked;
        const { models } = readSchema(findSchemaPath());
        this.unlinked = models
            .filter((m) => {
                const column = m.fields.find((f) => f.name === 'organization_id' && f.kind === 'scalar');
                if (!column) return false;
                return !m.fields.some((f) => f.kind === 'object' && f.type === 'Organization' && f.relationFromFields.includes('organization_id'));
            })
            .map((m) => m.dbName ?? m.name);
        return this.unlinked;
    }
}
