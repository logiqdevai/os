import { PrismaService } from '@/core/databases/prisma/prisma.service';

/** First day of the current calendar month in UTC: usage limits reset then (IntegrationUsageDaily.date is a UTC day). */
export const monthStartUtc = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/**
 * This calendar month's usage of one connection (IntegrationUsageDaily sums). `cost_micros` is the estimated cost in micro-USD;
 * calls to models without a known price add requests but no cost. Shared by the limit check (OrgAiService) and the admin detail page.
 */
export async function monthToDateUsage(prisma: Pick<PrismaService, 'integrationUsageDaily'>, connectionId: string) {
    const since = monthStartUtc();
    const sum = await prisma.integrationUsageDaily.aggregate({
        where: { integration_connection_id: connectionId, date: { gte: since } },
        _sum: { requests: true, failures: true, cost_micros: true },
    });
    return { since, requests: sum._sum.requests ?? 0, failures: sum._sum.failures ?? 0, cost_micros: Number(sum._sum.cost_micros ?? 0) };
}
