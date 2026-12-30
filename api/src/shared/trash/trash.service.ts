import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ModuleKey, OrganizationStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { paginate } from '@/shared/utils/pagination/pagination.utils';
import { TrashApp, TRASH_APP_BY_MODULE, TRASH_APPS } from './trash.constants';
import { TrashableType, TrashDb, TrashRegistry, TrashRow } from './trash.registry';
import type { TrashListQuery, UpdateAppTrashSettingsInput, UpdateTrashDefaultInput } from './dto/trash.dto';

const DAY = 86_400_000;
/** Rows purged per type per daily run (the rest go the next night). */
const PURGE_BATCH = 500;

export interface TrashItem {
    type: string;
    label: string;
    id: string;
    title: string;
    subtitle: string | null;
    deleted_at: Date;
    deleted_by: { id: string; name: string } | null;
    /** When the daily job deletes it for good; null = kept until someone empties the trash. */
    purge_at: Date | null;
    route: string | null;
}

type Scoped = { type: TrashableType; where: Record<string, unknown> };

/**
 * The shared trash (every app, one model): records go to the trash with `deleted_at`, stay restorable for the app's
 * trash period (the organization default, or the app's own), then the daily job deletes them permanently. Archive is
 * separate and never purged.
 *
 * Permissions: a type's `*.delete` key moves its records to the trash and restores them; the app's
 * `*.trash.manage` key sees the whole trash, deletes permanently, empties it and sets the app's period;
 * `organizations.retention.manage` sets the organization default. A legal hold (Admin → Data retention) stops every
 * permanent delete, manual and automatic.
 */
@Injectable()
export class TrashService {
    private readonly logger = new Logger(TrashService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: TrashRegistry,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
    ) { }

    // --- Moving to the trash (called by the owning module after its own access checks) ---------------------------

    /**
     * Move one record to the trash. The module calls this from its delete endpoint / MCP tool after loading the record
     * with its own access rules; the trash service checks the type's own guard (e.g. drafts only), writes the columns,
     * the audit event and the `<prefix>.trashed` event.
     */
    async moveToTrash(ctx: OrgContext, typeKey: string, id: string) {
        const type = this.type(typeKey);
        const row = await type.delegate(this.prisma).findFirst({ where: { id, ...this.orgWhere(type, ctx.organization_id), deleted_at: null }, select: this.select(type) });
        if (!row) throw new NotFoundException({ message: `${type.label} not found`, code: 'not_found' });
        await type.assertTrashable?.(ctx, row);
        const now = new Date();
        const title = this.title(type, row);
        await this.prisma.$transaction(async (tx) => {
            await type.delegate(tx).update({ where: { id }, data: { ...type.trash_data, deleted_at: now, [this.byField(type)]: this.byValue(type, ctx) } });
            await this.audit.record(ctx, `${type.type}.trashed`, { resource_type: type.type, resource_id: id, metadata: { title } }, tx);
        });
        this.events.publish(ctx, {
            event_key: `${type.event_prefix}.trashed`, module: type.module, entity_type: type.entity_type ?? null, entity_kind: type.entity_type ? null : type.type, entity_id: id,
            payload: { title },
            activity: type.entity_type ? { summary: `moved ${type.label.toLowerCase()} ${title} to the trash`, entity_label: title } : undefined,
        });
        return { id, trashed: true, purge_at: await this.purgeAt(ctx.organization_id, type.module, now) };
    }

    // --- Reading -----------------------------------------------------------------------------------------------

    /** One app's trash: rows of every type the caller may see, newest first, plus the per-type counts and the period. */
    async list(ctx: OrgContext, query: TrashListQuery) {
        const app = this.app(ctx, query.module);
        const scoped = await this.readableTypes(ctx, app);
        if (!scoped.length) throw new ForbiddenException({ message: `You cannot see the ${app.label} trash`, code: 'permission_denied' });
        const selected = query.type ? scoped.filter((s) => s.type.type === query.type) : scoped;
        if (query.type && !selected.length) throw new ForbiddenException({ message: 'You cannot see this part of the trash', code: 'permission_denied' });

        const where = (s: Scoped) => ({ ...s.where, ...this.searchWhere(s.type, query.search) });
        const counts = await Promise.all(scoped.map(async (s) => ({ s, count: await s.type.delegate(this.prisma).count({ where: where(s) }) as number })));
        const days = await this.retentionDays(ctx.organization_id, app.module);

        // Merge the newest rows of each selected type, then cut the requested page.
        const take = query.page * query.limit;
        const rows = (await Promise.all(selected.map(async (s) => {
            const found: TrashRow[] = await s.type.delegate(this.prisma).findMany({ where: where(s), select: this.select(s.type), orderBy: { deleted_at: 'desc' }, take });
            return found.map((row) => ({ type: s.type, row }));
        }))).flat().sort((a, b) => b.row.deleted_at!.getTime() - a.row.deleted_at!.getTime()).slice((query.page - 1) * query.limit, take);

        const total = counts.filter((c) => selected.includes(c.s)).reduce((n, c) => n + c.count, 0);
        const people = await this.people(rows.map((r) => ({ type: r.type, row: r.row })));
        const data: TrashItem[] = rows.map(({ type, row }) => this.item(type, row, days, people));
        return {
            ...paginate(data, total, query),
            types: counts.map(({ s, count }) => ({ type: s.type.type, label: s.type.label, plural: s.type.plural, count })),
            retention_days: days,
            can_manage: ctx.can(app.manage_permission),
            legal_hold: await this.legalHold(ctx.organization_id),
        };
    }

    // --- Restore / permanent delete ----------------------------------------------------------------------------

    async restore(ctx: OrgContext, typeKey: string, id: string) {
        const type = this.type(typeKey);
        const row = await this.trashed(ctx, type, id);
        await type.assertRestorable?.(ctx, row);
        const title = this.title(type, row);
        if (type.custom) {
            await type.custom.restore(ctx, id);
            return { id, restored: true };
        }
        await this.prisma.$transaction(async (tx) => {
            await type.delegate(tx).update({ where: { id }, data: { ...type.restore_data, deleted_at: null, [this.byField(type)]: null } });
            await this.audit.record(ctx, `${type.type}.restored_from_trash`, { resource_type: type.type, resource_id: id, metadata: { title } }, tx);
        });
        this.events.publish(ctx, {
            event_key: `${type.event_prefix}.restored_from_trash`, module: type.module, entity_type: type.entity_type ?? null, entity_kind: type.entity_type ? null : type.type, entity_id: id,
            payload: { title },
            activity: type.entity_type ? { summary: `restored ${type.label.toLowerCase()} ${title} from the trash`, entity_label: title } : undefined,
        });
        return { id, restored: true };
    }

    /** Delete one trashed record for good (the app's manage key; never during a legal hold). */
    async purge(ctx: OrgContext, typeKey: string, id: string) {
        const type = this.type(typeKey);
        this.assertManage(ctx, type.module);
        if (type.manual_purge_blocked) throw new ConflictException({ message: type.manual_purge_blocked, code: 'manual_purge_blocked' });
        await this.assertNoLegalHold(ctx.organization_id);
        const row = await this.trashed(ctx, type, id);
        await this.purgeRow(ctx, type, row, false);
        return { id, purged: true };
    }

    /** Delete everything in one app's trash (optionally one type) that the caller manages. */
    async empty(ctx: OrgContext, module: ModuleKey, typeKey?: string) {
        const app = this.app(ctx, module);
        this.assertManage(ctx, module);
        await this.assertNoLegalHold(ctx.organization_id);
        const types = this.registry.forModule(module).filter((t) => !t.manual_purge_blocked && (!typeKey || t.type === typeKey));
        if (typeKey && !types.length) throw new BadRequestException({ message: 'This part of the trash cannot be emptied here', code: 'trash_type_invalid' });
        let purged = 0;
        const failed: { type: string; id: string; reason: string }[] = [];
        for (const type of types) {
            const rows: TrashRow[] = await type.delegate(this.prisma).findMany({ where: { ...this.orgWhere(type, ctx.organization_id), deleted_at: { not: null } }, select: this.select(type), orderBy: { deleted_at: 'asc' } });
            for (const row of rows) {
                try {
                    await this.purgeRow(ctx, type, row, false);
                    purged += 1;
                } catch (error) {
                    failed.push({ type: type.type, id: row.id, reason: this.reason(error) });
                }
            }
        }
        await this.audit.record(ctx, 'trash.emptied', { resource_type: 'trash', resource_id: ctx.organization_id, metadata: { module: app.module, type: typeKey ?? null, purged, failed: failed.length } });
        return { purged, failed };
    }

    // --- Settings ----------------------------------------------------------------------------------------------

    /** The organization default and every app's period (what each app uses, and whether the caller may change it). */
    async settings(ctx: OrgContext) {
        const [org, rows, hold] = await Promise.all([
            this.prisma.organization.findUniqueOrThrow({ where: { id: ctx.organization_id }, select: { trash_retention_days: true } }),
            this.prisma.organizationModule.findMany({ where: { organization_id: ctx.organization_id }, select: { module: true, trash_retention_inherit: true, trash_retention_days: true } }),
            this.legalHold(ctx.organization_id),
        ]);
        const apps = TRASH_APPS.filter((a) => ctx.effective.modules.includes(a.module)).map((a) => {
            const row = rows.find((r) => r.module === a.module);
            const inherit = row?.trash_retention_inherit ?? true;
            return {
                module: a.module,
                label: a.label,
                inherit,
                retention_days: inherit ? null : row?.trash_retention_days ?? null,
                effective_days: inherit ? org.trash_retention_days : row?.trash_retention_days ?? null,
                can_manage: ctx.can(a.manage_permission),
            };
        });
        return { default_days: org.trash_retention_days, can_manage_default: ctx.can('organizations.retention.manage'), legal_hold: hold, apps };
    }

    async updateDefault(ctx: OrgContext, dto: UpdateTrashDefaultInput) {
        const before = await this.prisma.organization.findUniqueOrThrow({ where: { id: ctx.organization_id }, select: { trash_retention_days: true } });
        await this.prisma.organization.update({ where: { id: ctx.organization_id }, data: { trash_retention_days: dto.retention_days } });
        await this.audit.record(ctx, 'trash.retention_changed', { resource_type: 'organization', resource_id: ctx.organization_id, metadata: { scope: 'organization', before: before.trash_retention_days, after: dto.retention_days } });
        this.events.publish(ctx, { event_key: 'organizations.trash.retention_changed', module: ModuleKey.ADMINISTRATION, entity_kind: 'trash_retention', entity_id: ctx.organization_id, payload: { scope: 'organization', retention_days: dto.retention_days } });
        return this.settings(ctx);
    }

    async updateApp(ctx: OrgContext, module: ModuleKey, dto: UpdateAppTrashSettingsInput) {
        const app = this.app(ctx, module);
        this.assertManage(ctx, module);
        const where = { organization_id_module: { organization_id: ctx.organization_id, module } };
        const before = await this.prisma.organizationModule.findUnique({ where, select: { trash_retention_inherit: true, trash_retention_days: true } });
        const data = { trash_retention_inherit: dto.inherit, trash_retention_days: dto.inherit ? null : dto.retention_days ?? null };
        await this.prisma.organizationModule.upsert({ where, update: data, create: { organization_id: ctx.organization_id, module, ...data } });
        await this.audit.record(ctx, 'trash.retention_changed', { resource_type: 'organization_module', resource_id: module, metadata: { scope: 'app', module, before: before ?? null, after: data } });
        this.events.publish(ctx, { event_key: 'organizations.trash.retention_changed', module: app.module, entity_kind: 'trash_retention', entity_id: ctx.organization_id, payload: { scope: 'app', module, ...data } });
        return (await this.settings(ctx)).apps.find((a) => a.module === module);
    }

    /** Days a trashed record of this app stays restorable; null = until someone empties the trash. */
    async retentionDays(organizationId: string, module: ModuleKey): Promise<number | null> {
        const [org, row] = await Promise.all([
            this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { trash_retention_days: true } }),
            this.prisma.organizationModule.findUnique({ where: { organization_id_module: { organization_id: organizationId, module } }, select: { trash_retention_inherit: true, trash_retention_days: true } }),
        ]);
        return row && !row.trash_retention_inherit ? row.trash_retention_days : org.trash_retention_days;
    }

    async purgeAt(organizationId: string, module: ModuleKey, deletedAt: Date) {
        const days = await this.retentionDays(organizationId, module);
        return days === null ? null : new Date(deletedAt.getTime() + days * DAY);
    }

    // --- Daily purge -------------------------------------------------------------------------------------------

    /** Deletes records whose trash period ended, for every organization and app. Skips organizations on legal hold. */
    @Cron('30 4 * * *', { name: 'trash-purge-daily' })
    async purgeExpired() {
        const orgs = await this.prisma.organization.findMany({ where: { deleted_at: null, status: { notIn: [OrganizationStatus.DELETED, OrganizationStatus.PENDING_DELETION] } }, select: { id: true } });
        for (const { id } of orgs) {
            try {
                await this.purgeExpiredFor(id);
            } catch (error) {
                this.logger.warn(`trash purge failed for ${id}: ${this.reason(error)}`);
            }
        }
    }

    /** One organization's run (also used by tests). Returns what was purged per type. */
    async purgeExpiredFor(organizationId: string) {
        if (await this.legalHold(organizationId)) return { skipped: 'legal_hold' as const, results: [] };
        const ctx = { ...(await this.authorization.contextFor({ organization_id: organizationId, channel: 'automation' })), actor_type: 'SYSTEM' as const };
        const results: { type: string; purged: number; failed: number }[] = [];
        for (const app of TRASH_APPS) {
            const days = await this.retentionDays(organizationId, app.module);
            if (days === null) continue;
            const cutoff = new Date(Date.now() - days * DAY);
            for (const type of this.registry.forModule(app.module)) {
                const rows: TrashRow[] = await type.delegate(this.prisma).findMany({ where: { ...this.orgWhere(type, organizationId), deleted_at: { lt: cutoff } }, select: this.select(type), orderBy: { deleted_at: 'asc' }, take: PURGE_BATCH });
                let purged = 0;
                let failed = 0;
                for (const row of rows) {
                    try {
                        await this.purgeRow(ctx, type, row, true);
                        purged += 1;
                    } catch (error) {
                        failed += 1;
                        this.logger.warn(`trash purge of ${type.type} ${row.id} failed: ${this.reason(error)}`);
                    }
                }
                if (purged || failed) results.push({ type: type.type, purged, failed });
            }
        }
        if (results.length) await this.audit.record(ctx, 'trash.purged_automatically', { resource_type: 'trash', resource_id: organizationId, metadata: { results } });
        return { skipped: null, results };
    }

    // --- Internals ---------------------------------------------------------------------------------------------

    private async purgeRow(ctx: OrgContext, type: TrashableType, row: TrashRow, automatic: boolean) {
        const title = this.title(type, row);
        const run = async (db: TrashDb) => {
            await type.purge(ctx, row, db);
            if (type.entity_type) await this.removeReferences(db, type, [row.id]);
            if (!type.self_audited) await this.audit.record(ctx, `${type.type}.purged`, { resource_type: type.type, resource_id: row.id, metadata: { title, automatic } }, db as Prisma.TransactionClient);
        };
        if (type.own_transaction) await run(this.prisma);
        else await this.prisma.$transaction((tx) => run(tx), { timeout: 30_000 });
        if (!type.self_audited) {
            this.events.publish(ctx, { event_key: `${type.event_prefix}.deleted`, module: type.module, entity_type: type.entity_type ?? null, entity_kind: type.entity_type ? null : type.type, entity_id: row.id, payload: { title, automatic } });
        }
    }

    /** Platform rows that point at the record by entity type + id (01 platform tables): tags, custom fields, notes, links. */
    private async removeReferences(db: TrashDb, type: TrashableType, ids: string[]) {
        const where = { entity_type: type.entity_type!, entity_id: { in: ids } };
        await db.tagging.deleteMany({ where });
        await db.customFieldValue.deleteMany({ where });
        await db.crmNote.deleteMany({ where });
        await db.boardRecordLink.deleteMany({ where });
        await db.calendarEventLink.deleteMany({ where });
        await db.commMessageLink.deleteMany({ where });
        await db.taskLink.deleteMany({ where });
        await db.wikiPageLink.deleteMany({ where });
        await db.documentAttachment.deleteMany({ where });
    }

    private type(typeKey: string) {
        const type = this.registry.get(typeKey);
        if (!type) throw new BadRequestException({ message: `Unknown trash type ${typeKey}`, code: 'trash_type_invalid' });
        return type;
    }

    private app(ctx: OrgContext, module: ModuleKey): TrashApp {
        const app = TRASH_APP_BY_MODULE.get(module);
        if (!app) throw new BadRequestException({ message: 'This app has no trash', code: 'trash_module_invalid' });
        if (!ctx.effective.modules.includes(module)) throw new ForbiddenException({ message: `${app.label} is turned off for this organization`, code: 'module_disabled' });
        return app;
    }

    private assertManage(ctx: OrgContext, module: ModuleKey) {
        const app = this.app(ctx, module);
        if (!ctx.can(app.manage_permission)) {
            this.audit.recordDenied(ctx, [app.manage_permission], 'trash');
            throw new ForbiddenException({ message: `You need ${app.manage_permission} to delete from the ${app.label} trash`, code: 'permission_denied' });
        }
    }

    /** Types of the app the caller may see, each with its read filter. */
    private async readableTypes(ctx: OrgContext, app: TrashApp): Promise<Scoped[]> {
        const manage = ctx.can(app.manage_permission);
        const out: Scoped[] = [];
        for (const type of this.registry.forModule(app.module)) {
            if (!manage && !type.permissions.some((k) => ctx.can(k))) continue;
            const scope = manage || !type.scope ? {} : await type.scope(ctx);
            if (scope === null) continue;
            out.push({ type, where: { ...this.orgWhere(type, ctx.organization_id), deleted_at: { not: null }, AND: [scope] } });
        }
        return out;
    }

    /** A trashed row the caller may act on (404 when it is not in the trash or out of the caller's reach). */
    private async trashed(ctx: OrgContext, type: TrashableType, id: string): Promise<TrashRow> {
        const app = this.app(ctx, type.module);
        const scoped = (await this.readableTypes(ctx, app)).find((s) => s.type === type);
        if (!scoped) throw new ForbiddenException({ message: `You cannot restore ${type.plural.toLowerCase()}`, code: 'permission_denied' });
        const row = await type.delegate(this.prisma).findFirst({ where: { ...scoped.where, id }, select: this.select(type) });
        if (!row) throw new NotFoundException({ message: `${type.label} is not in the trash`, code: 'not_in_trash' });
        return row;
    }

    private searchWhere(type: TrashableType, search?: string) {
        if (!search || !type.search?.length) return {};
        return { OR: type.search.map((field) => ({ [field]: { contains: search, mode: 'insensitive' } })) };
    }

    private select(type: TrashableType) {
        return { ...type.select, id: true, ...(type.org_where ? {} : { organization_id: true }), deleted_at: true, [this.byField(type)]: true };
    }

    /** Rows of this type that belong to the organization. */
    orgWhere(type: TrashableType, organizationId: string): Record<string, unknown> {
        return type.org_where ? type.org_where(organizationId) : { organization_id: organizationId };
    }

    private byField(type: TrashableType) {
        return type.deleted_by_field ?? 'deleted_by_membership_id';
    }

    private byValue(type: TrashableType, ctx: OrgContext) {
        return this.byField(type) === 'deleted_by_user_id' ? ctx.user_id : ctx.membership_id;
    }

    private title(type: TrashableType, row: TrashRow) {
        return type.display(row).title?.trim() || `Untitled ${type.label.toLowerCase()}`;
    }

    /** Names of the people who trashed the rows (membership or user ids, by type). */
    private async people(rows: { type: TrashableType; row: TrashRow }[]) {
        const membershipIds = new Set<string>();
        const userIds = new Set<string>();
        for (const { type, row } of rows) {
            const id = row[this.byField(type)];
            if (!id) continue;
            (this.byField(type) === 'deleted_by_user_id' ? userIds : membershipIds).add(id);
        }
        const [memberships, users] = await Promise.all([
            membershipIds.size ? this.prisma.membership.findMany({ where: { id: { in: [...membershipIds] } }, select: { id: true, user: { select: { display_name: true, email: true } } } }) : [],
            userIds.size ? this.prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, display_name: true, email: true } }) : [],
        ]);
        const names = new Map<string, string>();
        memberships.forEach((m) => names.set(m.id, m.user.display_name || m.user.email));
        users.forEach((u) => names.set(u.id, u.display_name || u.email));
        return names;
    }

    private item(type: TrashableType, row: TrashRow, days: number | null, people: Map<string, string>): TrashItem {
        const d = type.display(row);
        const byId = row[this.byField(type)] as string | null;
        return {
            type: type.type,
            label: type.label,
            id: row.id,
            title: this.title(type, row),
            subtitle: d.subtitle ?? null,
            deleted_at: row.deleted_at!,
            deleted_by: byId ? { id: byId, name: people.get(byId) ?? 'Former member' } : null,
            purge_at: days === null ? null : new Date(row.deleted_at!.getTime() + days * DAY),
            route: type.route?.(row.id) ?? null,
        };
    }

    /** Any legal hold in Admin → Data retention suspends every clean-up, the trash included. */
    async legalHold(organizationId: string) {
        return !!(await this.prisma.organizationRetentionPolicy.findFirst({ where: { organization_id: organizationId, legal_hold: true }, select: { id: true } }));
    }

    private async assertNoLegalHold(organizationId: string) {
        if (await this.legalHold(organizationId)) throw new ConflictException({ message: 'A legal hold is on: nothing can be deleted permanently until it is lifted (Admin → Data retention)', code: 'legal_hold' });
    }

    private reason(error: unknown) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return 'Another record still points at it';
        return (error as Error)?.message ?? String(error);
    }
}
