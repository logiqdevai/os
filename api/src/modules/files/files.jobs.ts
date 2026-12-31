import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { OrganizationStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RetentionService } from './services/retention.service';

/** Daily retention run (17 §13): applies every active document retention policy, organization by organization. */
@Injectable()
export class FilesJobs {
    private readonly logger = new Logger(FilesJobs.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly retention: RetentionService,
    ) { }

    @Cron('15 3 * * *', { name: 'documents-retention-daily' })
    async applyRetention() {
        const orgs = await this.prisma.documentRetentionPolicy.findMany({
            where: { is_active: true, archived_at: null, organization: { deleted_at: null, status: { notIn: [OrganizationStatus.DELETED, OrganizationStatus.PENDING_DELETION] } } },
            distinct: ['organization_id'],
            select: { organization_id: true },
        });
        for (const { organization_id } of orgs) {
            try {
                const r = await this.retention.applyExpiredFor(organization_id);
                if (r.archived || r.trashed || r.deletion_requested) this.logger.log(`retention ${organization_id}: ${JSON.stringify(r)}`);
            } catch (error) {
                this.logger.warn(`retention run failed for ${organization_id}: ${(error as Error).message}`);
            }
        }
    }
}
