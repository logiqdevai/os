import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Teams the caller belongs to now. */
export async function currentTeamIds(prisma: PrismaService, ctx: OrgContext): Promise<string[]> {
    if (!ctx.membership_id) return [];
    const rows = await prisma.teamMembership.findMany({ where: { membership_id: ctx.membership_id, ended_at: null }, select: { team_id: true } });
    return rows.map((r) => r.team_id);
}
