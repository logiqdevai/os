import { MembershipStatus, Prisma, ProjectStatusCategory } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { MEMBER_SUMMARY_SELECT } from '@/shared/constants/person-select';

export const PROJECT_READ = 'projects.projects.read';

/** Projects the caller may act on with `key`: organization-wide, or by project/branch/team/customer scope, ownership or membership. */
export function projectScopeWhere(ctx: OrgContext, key = PROJECT_READ): Prisma.ProjectWhereInput {
    const scope = ctx.scopeOf(key);
    if (!scope) return { id: { in: [] } };
    if (scope.organization) return {};
    const or: Prisma.ProjectWhereInput[] = [
        { id: { in: scope.project_ids } },
        { branch_id: { in: scope.branch_ids } },
        { branches: { some: { branch_id: { in: scope.branch_ids } } } },
        { team_id: { in: scope.team_ids } },
        { company_id: { in: scope.customer_ids } },
    ];
    if (ctx.membership_id) {
        or.push({ owner_membership_id: ctx.membership_id }, { members: { some: { membership_id: ctx.membership_id, is_active: true } } });
    }
    return { OR: or };
}

/** Status categories that mean the project is no longer in delivery. */
export const CLOSED_PROJECT_CATEGORIES: ProjectStatusCategory[] = [ProjectStatusCategory.COMPLETED, ProjectStatusCategory.CANCELLED, ProjectStatusCategory.ARCHIVED];

/** Target-completion windows of the project list `due` filter (UTC calendar week Mon–Sun, month, quarter). */
export type ProjectDueFilter = 'overdue' | 'week' | 'month' | 'next_30_days' | 'quarter' | 'none';

export function dueWhere(due: ProjectDueFilter, now = new Date()): Prisma.ProjectWhereInput {
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const y = today.getUTCFullYear();
    const m = today.getUTCMonth();
    const range = (gte: Date, lt: Date): Prisma.ProjectWhereInput => ({ target_completion: { gte, lt } });
    switch (due) {
        case 'overdue':
            return { target_completion: { lt: today }, actual_completion: null, OR: [{ status_id: null }, { status: { category: { notIn: CLOSED_PROJECT_CATEGORIES } } }] };
        case 'week': {
            const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000);
            return range(monday, new Date(monday.getTime() + 7 * 86_400_000));
        }
        case 'month':
            return range(new Date(Date.UTC(y, m, 1)), new Date(Date.UTC(y, m + 1, 1)));
        case 'next_30_days':
            return range(today, new Date(today.getTime() + 31 * 86_400_000));
        case 'quarter': {
            const q = Math.floor(m / 3) * 3;
            return range(new Date(Date.UTC(y, q, 1)), new Date(Date.UTC(y, q + 3, 1)));
        }
        case 'none':
            return { target_completion: null };
    }
}

/** `YYYY-MM-DD` / ISO string → Date (undefined stays undefined so PATCH leaves the column alone, null clears it). */
export function toDate(value: string | Date | null | undefined): Date | null | undefined {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    return value instanceof Date ? value : new Date(value);
}

/** Convert the listed date keys of a DTO in place-safe copy. */
export function withDates<T extends Record<string, unknown>>(dto: T, keys: readonly string[]): T {
    const out: Record<string, unknown> = { ...dto };
    for (const key of keys) if (key in out) out[key] = toDate(out[key] as string | null | undefined);
    return out as T;
}

/** Risk severity from probability × impact (1–5 each), 05 §29. */
export function riskSeverity(probability?: number | null, impact?: number | null) {
    if (!probability || !impact) return undefined;
    const score = probability * impact;
    if (score >= 16) return 'CRITICAL' as const;
    if (score >= 10) return 'HIGH' as const;
    if (score >= 5) return 'MEDIUM' as const;
    return 'LOW' as const;
}

/** Active members of the organization for assignee / owner pickers (name, email, job title only). */
export function listPeople(prisma: PrismaService, organizationId: string, search?: string, limit = 50) {
    return prisma.membership.findMany({
        where: {
            organization_id: organizationId,
            status: MembershipStatus.ACTIVE,
            ...(search && {
                user: {
                    OR: [
                        { display_name: { contains: search, mode: 'insensitive' } },
                        { first_name: { contains: search, mode: 'insensitive' } },
                        { last_name: { contains: search, mode: 'insensitive' } },
                        { email: { contains: search, mode: 'insensitive' } },
                    ],
                },
            }),
        },
        take: limit,
        orderBy: { user: { first_name: 'asc' } },
        select: MEMBER_SUMMARY_SELECT,
    });
}
