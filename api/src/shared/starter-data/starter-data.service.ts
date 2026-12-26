import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StarterDataContext } from './interfaces/starter-data.interface';
import { StarterDataRegistry } from './starter-data.registry';

export interface StarterDataApplyResult {
    applied: string[];
    deferred: string[];
    failed: { key: string; error: string }[];
}

/**
 * Applies every registered starter-data provider that has not run for the organization yet
 * (tracked in OrganizationStarterDataRun). Called after an organization is created and again when its
 * profile changes (deferred providers, e.g. tax rates once the country is set). Safe to call any number of times.
 * A failing provider is logged and retried on the next apply; it never blocks the caller.
 * On boot, existing organizations get the providers added since they were created (each still runs once).
 */
@Injectable()
export class StarterDataService implements OnApplicationBootstrap {
    private readonly logger = new Logger(StarterDataService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: StarterDataRegistry,
    ) { }

    onApplicationBootstrap() {
        // In the background: boot never waits for (or fails on) starter data.
        void this.applyPendingToAll().catch((error) => this.logger.error(`starter data backlog failed: ${(error as Error).message}`));
    }

    /** Runs the providers an existing organization has not had yet (e.g. ones registered after it was created). */
    async applyPendingToAll() {
        const keys = this.registry.all().map((p) => p.key);
        if (!keys.length) return;
        const orgs = await this.prisma.organization.findMany({
            where: { deleted_at: null },
            select: { id: true, _count: { select: { starter_data_runs: { where: { provider_key: { in: keys } } } } } },
        });
        for (const org of orgs.filter((o) => o._count.starter_data_runs < keys.length)) {
            const { applied } = await this.apply(org.id);
            if (applied.length) this.logger.log(`starter data for organization ${org.id}: ${applied.join(', ')}`);
        }
    }

    async apply(organizationId: string): Promise<StarterDataApplyResult> {
        const result: StarterDataApplyResult = { applied: [], deferred: [], failed: [] };
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { id: true, country: true, default_timezone: true, default_currency: true, default_language: true },
        });
        if (!org) return result;
        const done = new Set((await this.prisma.organizationStarterDataRun.findMany({ where: { organization_id: organizationId }, select: { provider_key: true } })).map((r) => r.provider_key));
        const ctx: StarterDataContext = {
            organization_id: org.id,
            country: org.country?.trim().toUpperCase() || null,
            timezone: org.default_timezone,
            currency: org.default_currency,
            language: org.default_language,
        };

        // Sequential on purpose: providers may build on each other (e.g. ledger settings pick the default tax rate).
        for (const provider of this.registry.all().filter((p) => !done.has(p.key))) {
            try {
                const outcome = (await provider.seed(ctx)) ?? 'applied';
                if (outcome === 'deferred') {
                    result.deferred.push(provider.key);
                    continue;
                }
                await this.prisma.organizationStarterDataRun.upsert({
                    where: { organization_id_provider_key: { organization_id: organizationId, provider_key: provider.key } },
                    create: { organization_id: organizationId, provider_key: provider.key },
                    update: {},
                });
                result.applied.push(provider.key);
            } catch (error) {
                const message = (error as Error).message;
                this.logger.error(`starter data ${provider.key} failed for organization ${organizationId}: ${message}`);
                result.failed.push({ key: provider.key, error: message });
            }
        }
        return result;
    }
}
