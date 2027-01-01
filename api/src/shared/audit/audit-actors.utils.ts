import { PrismaService } from '@/core/databases/prisma/prisma.service';

/**
 * Record timelines built from audit_events show who made a change and through which channel ("via API",
 * "via MCP (client)"). Rows keep plain service account ids; this resolves their names in one query so a change made
 * with a service account key shows the account instead of "System".
 */
export async function withServiceAccountNames<T extends { actor_service_account_id: string | null }>(prisma: PrismaService, organizationId: string, rows: T[]) {
    const ids = [...new Set(rows.map((r) => r.actor_service_account_id).filter(Boolean) as string[])];
    const accounts = ids.length ? await prisma.serviceAccount.findMany({ where: { id: { in: ids }, organization_id: organizationId }, select: { id: true, name: true } }) : [];
    const byId = new Map(accounts.map((a) => [a.id, a]));
    return rows.map((r) => ({ ...r, service_account: r.actor_service_account_id ? byId.get(r.actor_service_account_id) ?? null : null }));
}
