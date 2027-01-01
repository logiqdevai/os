import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MembershipStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { ActivityQuery, MyActivityQuery } from './dto/activity-query.schema';
import { AuditService } from '@/shared/audit/audit.service';
import { ActivityUndoRegistry } from '@/shared/activity-undo/activity-undo.registry';
import { UndoableActivity } from '@/shared/activity-undo/interfaces/activity-undo.interface';
import { USER_SUMMARY_SELECT } from '../../shared/constants/person-select';

const READ = 'notifications.activity.read';

/**
 * 14 §7 — activity feed read model (ActivityEvent rows written by the owning modules through EventsService.publish).
 * The feed never creates activity; audit_events stays the compliance trail.
 */
@Injectable()
export class ActivityService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly undoRegistry: ActivityUndoRegistry,
        private readonly audit: AuditService,
    ) { }

    /** Scope: organization-wide holders see everything; others see their branches / projects / customers and their own actions. */
    private scopeWhere(ctx: OrgContext): Prisma.ActivityEventWhereInput {
        const scope = ctx.scopeOf(READ);
        if (!scope || scope.organization) return {};
        return {
            OR: [
                { branch_id: { in: scope.branch_ids } },
                { project_id: { in: scope.project_ids } },
                { company_id: { in: scope.customer_ids } },
                ...(ctx.membership_id ? [{ actor_membership_id: ctx.membership_id }] : []),
            ],
        };
    }

    async findAll(ctx: OrgContext, query: ActivityQuery) {
        if (query.scope === 'project' && !query.project_id) throw new BadRequestException({ message: 'project_id is required for the project scope', code: 'project_required' });
        if (query.scope === 'customer' && !query.company_id) throw new BadRequestException({ message: 'company_id is required for the customer scope', code: 'company_required' });
        const where: Prisma.ActivityEventWhereInput = {
            AND: [
                { organization_id: ctx.organization_id },
                this.scopeWhere(ctx),
                ...(query.project_id ? [{ project_id: query.project_id }] : []),
                ...(query.company_id ? [{ company_id: query.company_id }] : []),
                ...(query.module ? [{ module: query.module }] : []),
                ...(query.actor_membership_id ? [{ actor_membership_id: query.actor_membership_id }] : []),
                ...(query.entity_type ? [{ entity_type: query.entity_type }] : []),
                ...(query.entity_id ? [{ entity_id: query.entity_id }] : []),
                ...(query.channel ? [{ channel: query.channel }] : []),
                ...(query.from || query.to ? [{ occurred_at: { ...(query.from && { gte: new Date(query.from) }), ...(query.to && { lte: new Date(query.to) }) } }] : []),
                ...(query.search ? [{ OR: [{ summary: { contains: query.search, mode: 'insensitive' as const } }, { entity_label: { contains: query.search, mode: 'insensitive' as const } }] }] : []),
            ],
        };
        const [items, total] = await Promise.all([
            this.prisma.activityEvent.findMany({ where, ...skipTake(query), orderBy: { occurred_at: 'desc' } }),
            this.prisma.activityEvent.count({ where }),
        ]);
        const undoable = await this.undoableIds(ctx, items);
        const rows = (await this.withActors(ctx, items)).map((r) => ({ ...r, undo: undoable.has(r.id) ? { label: this.undoRegistry.get(r.event_key)!.label } : null }));
        return paginate(rows, total, query);
    }

    /**
     * Members to filter the feed by (actor picker). Any membership status: the feed outlives offboarded members.
     * Lists names only, to holders of notifications.activity.read.
     */
    actors(ctx: OrgContext, search?: string) {
        return this.prisma.membership.findMany({
            where: {
                organization_id: ctx.organization_id,
                status: { not: MembershipStatus.INVITED },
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
            take: 50,
            orderBy: [{ user: { first_name: 'asc' } }, { user: { last_name: 'asc' } }],
            select: { id: true, status: true, user: { select: USER_SUMMARY_SELECT } },
        });
    }

    /**
     * Rows of the page the caller may undo now: a registered undo handler, the caller holds its inverse permission,
     * no later event on the record replaced this state, and the record is still in the state the event left it in.
     */
    private async undoableIds(ctx: OrgContext, rows: UndoableActivity[]): Promise<Set<string>> {
        const candidates = rows.filter((r) => {
            const h = r.entity_id ? this.undoRegistry.get(r.event_key) : undefined;
            return !!h && ctx.can(h.permission);
        });
        if (!candidates.length) return new Set();
        const supersedingKeys = [...new Set(candidates.flatMap((r) => this.undoRegistry.get(r.event_key)!.superseded_by))];
        const later = await this.prisma.activityEvent.findMany({
            where: {
                organization_id: ctx.organization_id,
                entity_id: { in: [...new Set(candidates.map((r) => r.entity_id as string))] },
                event_key: { in: supersedingKeys },
                occurred_at: { gte: candidates.reduce((min, r) => (r.occurred_at < min ? r.occurred_at : min), candidates[0].occurred_at) },
            },
            select: { id: true, entity_id: true, event_key: true, occurred_at: true },
        });
        const latest = candidates.filter((r) => {
            const keys = this.undoRegistry.get(r.event_key)!.superseded_by;
            return !later.some((l) => l.id !== r.id && l.entity_id === r.entity_id && keys.includes(l.event_key) && l.occurred_at > r.occurred_at);
        });
        const byKey = new Map<string, UndoableActivity[]>();
        for (const r of latest) byKey.set(r.event_key, [...(byKey.get(r.event_key) ?? []), r]);
        const out = new Set<string>();
        for (const [key, events] of byKey) {
            for (const id of await this.undoRegistry.get(key)!.applicable(ctx, events)) out.add(id);
        }
        return out;
    }

    /**
     * Undo one feed row through the owning module's service (14 §7). Refused when the event type has no safe inverse,
     * the caller lacks the inverse permission, or the record moved on since. The module records its own audit event
     * and activity for the inverse action; `notifications.activity.undone` links it back to the row that was undone.
     */
    async undo(ctx: OrgContext, id: string) {
        const row = await this.prisma.activityEvent.findFirst({ where: { AND: [{ id, organization_id: ctx.organization_id }, this.scopeWhere(ctx)] } });
        if (!row) throw new NotFoundException({ message: 'Activity not found', code: 'activity_not_found' });
        const handler = row.entity_id ? this.undoRegistry.get(row.event_key) : undefined;
        if (!handler) throw new BadRequestException({ message: 'This activity cannot be undone', code: 'activity_not_undoable' });
        if (!ctx.can(handler.permission)) throw new ForbiddenException({ message: 'You do not have permission to undo this', code: 'permission_denied', permission: handler.permission });
        if (!(await this.undoableIds(ctx, [row])).has(row.id)) {
            throw new ConflictException({ message: 'The record has changed since, so this can no longer be undone', code: 'activity_undo_stale' });
        }
        await handler.undo(ctx, row);
        await this.audit.record(ctx, 'notifications.activity.undone', {
            resource_type: 'activity_event', resource_id: row.id,
            metadata: { event_key: row.event_key, entity_type: row.entity_type, entity_id: row.entity_id, entity_label: row.entity_label },
        });
        return { id: row.id, undone: true };
    }

    /** The caller's own recent actions (Home "Recent"); never visible to others. */
    async mine(ctx: OrgContext, query: MyActivityQuery) {
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Only organization members have recent activity', code: 'activity_requires_membership' });
        const where: Prisma.ActivityEventWhereInput = {
            organization_id: ctx.organization_id,
            actor_membership_id: ctx.membership_id,
            ...(query.module && { module: query.module }),
            ...(query.search && { summary: { contains: query.search, mode: 'insensitive' } }),
        };
        const [items, total] = await Promise.all([
            this.prisma.activityEvent.findMany({ where, ...skipTake(query), orderBy: { occurred_at: 'desc' } }),
            this.prisma.activityEvent.count({ where }),
        ]);
        return paginate(await this.withActors(ctx, items), total, query);
    }

    /**
     * Feed rows keep plain actor ids (they outlive members, keys and accounts): resolve the member, the service account,
     * the API key and the member who confirmed an MCP call, so the feed can say "via API" / "via MCP (client)".
     */
    private async withActors<T extends { actor_membership_id: string | null; actor_service_account_id: string | null; api_key_id: string | null; confirmed_by_membership_id: string | null }>(ctx: OrgContext, rows: T[]) {
        const ids = (pick: (r: T) => string | null) => [...new Set(rows.map(pick).filter(Boolean) as string[])];
        const memberIds = [...new Set([...ids((r) => r.actor_membership_id), ...ids((r) => r.confirmed_by_membership_id)])];
        const saIds = ids((r) => r.actor_service_account_id);
        const keyIds = ids((r) => r.api_key_id);
        const [members, accounts, keys] = await Promise.all([
            memberIds.length ? this.prisma.membership.findMany({ where: { id: { in: memberIds }, organization_id: ctx.organization_id }, select: { id: true, user: { select: USER_SUMMARY_SELECT } } }) : [],
            saIds.length ? this.prisma.serviceAccount.findMany({ where: { id: { in: saIds }, organization_id: ctx.organization_id }, select: { id: true, name: true } }) : [],
            keyIds.length ? this.prisma.apiKey.findMany({ where: { id: { in: keyIds }, organization_id: ctx.organization_id }, select: { id: true, name: true, key_prefix: true } }) : [],
        ]);
        const memberById = new Map(members.map((a) => [a.id, a] as const));
        return rows.map((r) => ({
            ...r,
            actor: r.actor_membership_id ? memberById.get(r.actor_membership_id) ?? null : null,
            service_account: accounts.find((a) => a.id === r.actor_service_account_id) ?? null,
            api_key: keys.find((k) => k.id === r.api_key_id) ?? null,
            confirmed_by: r.confirmed_by_membership_id ? memberById.get(r.confirmed_by_membership_id) ?? null : null,
        }));
    }
}
