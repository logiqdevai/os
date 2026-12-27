import { BadGatewayException, BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CalendarConnectionStatus, CalendarKind, CalendarProvider, CalendarSyncDirection, CalendarSyncMappingStatus, ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ComposioClient, ComposioError } from '@/integrations/composio/composio.client';
import { CalendarSourcesService } from '../sources/calendar-sources.service';
import { CalendarSyncService, composioUserId } from './calendar-sync.service';
import { ConnectCalendarDto, UpdateConnectionCalendarDto, UpdateConnectionDto } from './dto/calendar-connection.dto';

const OWN = 'calendar.sync.manage_own';
const ORG = 'calendar.sync.manage';
const PROVIDER_LABEL: Record<CalendarProvider, string> = { GOOGLE: 'Google Calendar', MICROSOFT: 'Microsoft 365' };

/**
 * 19 §7, §10 — Google Calendar / Microsoft 365 connections. Members connect their own accounts (calendar.sync.manage_own,
 * several accounts allowed); organization connections for shared calendars need calendar.sync.manage. Composio runs the
 * OAuth flow; the connection becomes ACTIVE when the user comes back and the account is confirmed.
 */
@Injectable()
export class CalendarConnectionsService {
    private readonly logger = new Logger(CalendarConnectionsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly composio: ComposioClient,
        private readonly sync: CalendarSyncService,
        private readonly sources: CalendarSourcesService,
    ) { }

    private assertScope(ctx: OrgContext, scope: 'personal' | 'organization') {
        if (scope === 'organization' && !ctx.can(ORG)) throw new ForbiddenException({ message: 'Organization calendar connections need calendar.sync.manage', code: 'permission_denied', permissions: [ORG] });
        if (scope === 'personal' && (!ctx.membership_id || !ctx.can(OWN))) throw new ForbiddenException({ message: 'Connecting your calendar needs calendar.sync.manage_own', code: 'permission_denied', permissions: [OWN] });
    }

    /** Connections the caller may manage (404 otherwise, so ids do not leak). */
    private async load(ctx: OrgContext, id: string) {
        const c = await this.prisma.calendarConnection.findFirst({ where: { id, organization_id: ctx.organization_id }, include: { calendars: { orderBy: [{ is_primary: 'desc' }, { name: 'asc' }] } } });
        const mine = !!c?.membership_id && c.membership_id === ctx.membership_id && ctx.can(OWN);
        const org = !!c && !c.membership_id && ctx.can(ORG);
        if (!c || (!mine && !org)) throw new NotFoundException({ message: 'Connection not found', code: 'calendar_connection_not_found' });
        return c;
    }

    async list(ctx: OrgContext) {
        await this.dropAbandoned(ctx.organization_id);
        const or: Prisma.CalendarConnectionWhereInput[] = [];
        if (ctx.membership_id && ctx.can(OWN)) or.push({ membership_id: ctx.membership_id });
        if (ctx.can(ORG)) or.push({ membership_id: null });
        const rows = or.length ? await this.prisma.calendarConnection.findMany({
            where: { organization_id: ctx.organization_id, OR: or, status: { not: CalendarConnectionStatus.DISCONNECTED } },
            include: { calendars: { orderBy: [{ is_primary: 'desc' }, { name: 'asc' }], include: { calendar: { select: { id: true, name: true, kind: true } } } }, sync_runs: { orderBy: { started_at: 'desc' }, take: 1 } },
            orderBy: { created_at: 'asc' },
        }) : [];
        return {
            configured: this.composio.configured,
            can_manage_own: !!ctx.membership_id && ctx.can(OWN),
            can_manage_organization: ctx.can(ORG),
            push_source_options: this.pushSourceOptions(),
            data: rows.map((c) => this.view(c)),
        };
    }

    async findOne(ctx: OrgContext, id: string) {
        await this.load(ctx, id);
        const row = await this.prisma.calendarConnection.findUniqueOrThrow({
            where: { id },
            include: { calendars: { orderBy: [{ is_primary: 'desc' }, { name: 'asc' }], include: { calendar: { select: { id: true, name: true, kind: true } } } }, sync_runs: { orderBy: { started_at: 'desc' }, take: 10 } },
        });
        return { ...this.view(row), runs: row.sync_runs };
    }

    private pushSourceOptions() {
        const labels: Record<string, string> = { attended_events: 'Events I organize or attend on other calendars', message_reminders: 'Message reminders', crm_follow_ups: 'CRM follow-ups', crm_calls: 'CRM calls' };
        return this.sources.pushKeys().map((key) => ({ key, label: labels[key] ?? this.sources.get(key)?.label ?? key }));
    }

    private view(c: Prisma.CalendarConnectionGetPayload<{ include: { calendars: { include: { calendar: { select: { id: true; name: true; kind: true } } } }; sync_runs: true } }>) {
        const run = c.sync_runs[0] ?? null;
        return {
            id: c.id, provider: c.provider, provider_label: PROVIDER_LABEL[c.provider], scope: c.membership_id ? 'personal' : 'organization', status: c.status,
            account_email: c.account_email, sync_enabled: c.sync_enabled, sync_reminders: c.sync_reminders, remove_deleted_reminders: c.remove_deleted_reminders, push_sources: c.push_sources, default_direction: c.default_direction,
            last_synced_at: c.last_synced_at, last_error: c.last_error, last_error_at: c.last_error_at, created_at: c.created_at,
            last_run: run && { id: run.id, status: run.status, started_at: run.started_at, finished_at: run.finished_at, events_pulled: run.events_pulled, events_pushed: run.events_pushed, events_deleted: run.events_deleted, conflicts: run.conflicts, error: run.error },
            calendars: c.calendars.map((cc) => ({
                id: cc.id, external_id: cc.external_id, name: cc.name, color: cc.color, is_primary: cc.is_primary, access_role: cc.access_role, sync_enabled: cc.sync_enabled, direction: cc.direction,
                free_busy_only: cc.free_busy_only, is_default_target: cc.is_default_target, last_synced_at: cc.last_synced_at, last_error: cc.last_error, calendar: cc.calendar,
                writable: cc.access_role === 'owner' || cc.access_role === 'writer',
            })),
        };
    }

    // ------------------------------------------------------------------ connect

    /** Start the OAuth flow: returns the provider sign-in URL; the user comes back to /calendar/connections. */
    async connect(ctx: OrgContext, dto: ConnectCalendarDto) {
        this.assertScope(ctx, dto.scope);
        const adapter = this.sync.adapter(dto.provider);
        const row = await this.prisma.calendarConnection.create({
            data: { organization_id: ctx.organization_id, membership_id: dto.scope === 'personal' ? ctx.membership_id : null, provider: dto.provider, status: CalendarConnectionStatus.PENDING_AUTH, connected_by_user_id: ctx.user_id },
        });
        try {
            const callback = `${process.env.APP_URL ?? ''}/calendar/connections?connection=${row.id}`;
            const userId = composioUserId({ membership_id: dto.scope === 'personal' ? ctx.membership_id : null, organization_id: ctx.organization_id });
            const link = await this.composio.createLink(adapter.toolkit, userId, callback);
            await this.prisma.calendarConnection.update({ where: { id: row.id }, data: { composio_account_id: link.connected_account_id } });
            await this.audit.record(ctx, 'calendar.connection.started', { resource_type: 'calendar_connection', resource_id: row.id, metadata: { provider: dto.provider, scope: dto.scope } });
            return { id: row.id, redirect_url: link.redirect_url };
        } catch (err) {
            await this.prisma.calendarConnection.delete({ where: { id: row.id } });
            throw this.providerError(err);
        }
    }

    /** Back from the provider: confirm the Composio account, read the profile, discover calendars and run the first sync. */
    async complete(ctx: OrgContext, id: string) {
        const c = await this.load(ctx, id);
        if (!c.composio_account_id) throw new BadRequestException({ message: 'This connection was not started', code: 'calendar_connection_not_started' });
        // Already finished (page reloaded on the return URL): nothing to do, no second first-sync.
        if (c.status === CalendarConnectionStatus.ACTIVE) return this.findOne(ctx, id);
        const account = await this.composio.getAccount(c.composio_account_id).catch((err) => { throw this.providerError(err); });
        if (account.status !== 'ACTIVE') {
            if (['FAILED', 'EXPIRED'].includes(account.status)) await this.prisma.calendarConnection.update({ where: { id }, data: { status: CalendarConnectionStatus.ERROR, last_error: account.status_reason ?? `Authorization ${account.status.toLowerCase()}`, last_error_at: new Date() } });
            return { ...(await this.findOne(ctx, id)), pending: account.status !== 'FAILED' && account.status !== 'EXPIRED' };
        }
        const adapter = this.sync.adapter(c.provider);
        const profile = await adapter.profile(c.composio_account_id);
        // The same account connected twice: keep the older connection.
        const dup = await this.prisma.calendarConnection.findFirst({ where: { id: { not: id }, organization_id: c.organization_id, membership_id: c.membership_id, provider: c.provider, external_account_id: profile.external_account_id, status: { not: CalendarConnectionStatus.DISCONNECTED } } });
        if (dup && profile.external_account_id) {
            await this.composio.deleteAccount(c.composio_account_id).catch(() => undefined);
            await this.prisma.calendarConnection.delete({ where: { id } });
            throw new BadRequestException({ message: `${profile.email ?? 'This account'} is already connected`, code: 'calendar_already_connected', connection_id: dup.id });
        }
        await this.prisma.calendarConnection.update({ where: { id }, data: { status: CalendarConnectionStatus.ACTIVE, external_account_id: profile.external_account_id, account_email: profile.email, last_error: null } });
        await this.sync.ensureTriggers(id);
        await this.audit.record(ctx, 'calendar.connection.connected', { resource_type: 'calendar_connection', resource_id: id, metadata: { provider: c.provider, account: profile.email, scope: c.membership_id ? 'personal' : 'organization' } });
        this.events.publish(ctx, { event_key: 'calendar.connection_connected', module: ModuleKey.CALENDAR, entity_kind: 'calendar_connection', entity_id: id, payload: { provider: c.provider, account_email: profile.email } });
        // The first sync can take a minute or more: it runs in the background, the page follows the run (last_run RUNNING).
        void this.sync.syncConnection(id, { pull: true, trigger: 'full', discover: true }).catch((err) => this.logger.warn(`first sync ${id}: ${(err as Error).message}`));
        return this.findOne(ctx, id);
    }

    /** Sign-ins started more than an hour ago and never finished: remove the row and the unused Composio account. */
    private async dropAbandoned(organizationId: string) {
        const stale = await this.prisma.calendarConnection.findMany({ where: { organization_id: organizationId, status: CalendarConnectionStatus.PENDING_AUTH, created_at: { lt: new Date(Date.now() - 3_600_000) } }, select: { id: true, composio_account_id: true } });
        for (const s of stale) {
            if (s.composio_account_id && this.composio.configured) await this.composio.deleteAccount(s.composio_account_id).catch(() => undefined);
            await this.prisma.calendarConnection.delete({ where: { id: s.id } }).catch(() => undefined);
        }
    }

    /** Composio failures as clear API errors (never the raw key or tokens). */
    private providerError(err: unknown) {
        if (!(err instanceof ComposioError)) return err;
        if (err.code?.startsWith('APIKey_') || err.status === 401) {
            this.logger.error(`Composio rejected the API key (${err.code ?? err.status})`);
            return new ServiceUnavailableException({ message: 'Calendar sync is not set up correctly: the integration service rejected the server key. Ask an administrator to check COMPOSIO_API_KEY.', code: 'calendar_sync_misconfigured' });
        }
        this.logger.warn(`Composio: ${err.message}`);
        return new BadGatewayException({ message: `The calendar provider could not be reached: ${err.message}`.slice(0, 300), code: 'calendar_provider_error' });
    }

    // ------------------------------------------------------------------ settings

    async update(ctx: OrgContext, id: string, dto: UpdateConnectionDto) {
        const c = await this.load(ctx, id);
        if (dto.push_sources) {
            const allowed = this.sources.pushKeys();
            const unknown = dto.push_sources.filter((k) => !allowed.includes(k));
            if (unknown.length) throw new BadRequestException({ message: `Unknown items: ${unknown.join(', ')}`, code: 'invalid_push_source' });
        }
        await this.prisma.calendarConnection.update({
            where: { id },
            data: {
                sync_enabled: dto.sync_enabled, sync_reminders: dto.sync_reminders, remove_deleted_reminders: dto.remove_deleted_reminders, push_sources: dto.push_sources ? [...new Set(dto.push_sources)] : undefined, default_direction: dto.default_direction,
                ...(dto.sync_enabled === true && c.status === CalendarConnectionStatus.PAUSED && { status: CalendarConnectionStatus.ACTIVE }),
            },
        });
        await this.audit.record(ctx, 'calendar.connection.updated', { resource_type: 'calendar_connection', resource_id: id, metadata: { before: { sync_enabled: c.sync_enabled, sync_reminders: c.sync_reminders, remove_deleted_reminders: c.remove_deleted_reminders, push_sources: c.push_sources }, after: dto } });
        if (dto.sync_enabled !== false) this.sync.enqueue(id, { pull: dto.sync_enabled === true, delay: 500 });
        return this.findOne(ctx, id);
    }

    async updateCalendar(ctx: OrgContext, id: string, calendarRowId: string, dto: UpdateConnectionCalendarDto) {
        const c = await this.load(ctx, id);
        const cc = c.calendars.find((x) => x.id === calendarRowId);
        if (!cc) throw new NotFoundException({ message: 'Calendar not found', code: 'calendar_not_found' });
        const writable = cc.access_role === 'owner' || cc.access_role === 'writer';
        if (dto.direction && dto.direction !== CalendarSyncDirection.PULL_ONLY && !writable) throw new BadRequestException({ message: 'This calendar is read-only on the provider: it can only be shown in the app', code: 'calendar_read_only' });
        if (dto.is_default_target && !c.membership_id) throw new BadRequestException({ message: 'Organization connections have no default calendar', code: 'invalid_default_target' });
        if (dto.calendar_id) {
            // Organization connections may link to an existing shared calendar.
            const target = await this.prisma.calendar.findFirst({ where: { id: dto.calendar_id, organization_id: ctx.organization_id, archived_at: null } });
            if (!target || (c.membership_id ? !(target.owner_membership_id === c.membership_id && (target.kind === CalendarKind.PERSONAL || target.kind === CalendarKind.EXTERNAL)) : target.kind === CalendarKind.PERSONAL)) {
                throw new NotFoundException({ message: 'Calendar not found', code: 'calendar_not_found' });
            }
        }
        await this.prisma.$transaction(async (tx) => {
            if (dto.is_default_target) await tx.calendarConnectionCalendar.updateMany({ where: { connection: { organization_id: c.organization_id, membership_id: c.membership_id } }, data: { is_default_target: false } });
            const resetCursor = dto.calendar_id !== undefined && dto.calendar_id !== cc.calendar_id;
            await tx.calendarConnectionCalendar.update({
                where: { id: cc.id },
                data: {
                    sync_enabled: dto.sync_enabled, direction: dto.direction, free_busy_only: dto.free_busy_only, is_default_target: dto.is_default_target,
                    ...(dto.calendar_id !== undefined && { calendar_id: dto.calendar_id }),
                    ...(resetCursor && { sync_cursor: null }),
                },
            });
            if (resetCursor) await tx.calendarEventSyncMapping.deleteMany({ where: { connection_calendar_id: cc.id } });
            if (dto.free_busy_only !== undefined && cc.calendar_id) {
                const local = await tx.calendar.findUnique({ where: { id: cc.calendar_id }, select: { kind: true } });
                if (local?.kind === CalendarKind.EXTERNAL) await tx.calendar.update({ where: { id: cc.calendar_id }, data: { free_busy_only: dto.free_busy_only } });
            }
        });
        if (dto.sync_enabled === false) await this.stopCalendar(c.provider, c.composio_account_id, cc.id, cc.external_id);
        await this.sync.linkCalendars(id);
        if (c.membership_id) await this.sync.ensureDefaultTarget(c.organization_id, c.membership_id);
        await this.audit.record(ctx, 'calendar.connection_calendar.updated', { resource_type: 'calendar_connection', resource_id: id, metadata: { calendar: cc.name, before: { sync_enabled: cc.sync_enabled, direction: cc.direction, is_default_target: cc.is_default_target }, after: dto } });
        if (dto.sync_enabled !== false) this.sync.enqueue(id, { pull: true, delay: 500 });
        return this.findOne(ctx, id);
    }

    /** Sync turned off for one remote calendar: remove the copies the app pushed there and the events it pulled. */
    private async stopCalendar(provider: CalendarProvider, account: string | null, ccId: string, externalId: string) {
        const adapter = this.sync.adapter(provider);
        const mappings = await this.prisma.calendarEventSyncMapping.findMany({ where: { connection_calendar_id: ccId } });
        for (const m of mappings) {
            const pulled = m.source === 'calendar_event' && (await this.prisma.calendarEvent.count({ where: { id: m.source_id, source: 'SYNCED' } }));
            if (pulled) await this.prisma.calendarEvent.deleteMany({ where: { id: m.source_id, source: 'SYNCED' } });
            else if (account && m.status !== CalendarSyncMappingStatus.DELETED_REMOTELY) await adapter.remove(account, externalId, m.external_id).catch((err) => this.logger.warn(`remove ${m.external_id}: ${(err as Error).message}`));
        }
        await this.prisma.calendarEventSyncMapping.deleteMany({ where: { connection_calendar_id: ccId } });
        await this.prisma.calendarConnectionCalendar.update({ where: { id: ccId }, data: { sync_cursor: null, is_default_target: false } });
    }

    async syncNow(ctx: OrgContext, id: string) {
        const c = await this.load(ctx, id);
        if (c.status !== CalendarConnectionStatus.ACTIVE) throw new BadRequestException({ message: 'Reconnect this account before syncing', code: 'calendar_connection_inactive' });
        void this.sync.syncConnection(id, { pull: true, trigger: 'full', discover: true }).catch((err) => this.logger.warn(`sync ${id}: ${(err as Error).message}`));
        await this.audit.record(ctx, 'calendar.connection.synced', { resource_type: 'calendar_connection', resource_id: id, metadata: {} });
        return this.findOne(ctx, id);
    }

    /**
     * Disconnect: the copies the app pushed to the provider are removed, pulled events and the EXTERNAL calendars made for
     * this account are removed from the app, and the Composio account (with its tokens) is deleted.
     */
    async disconnect(ctx: OrgContext, id: string) {
        const c = await this.load(ctx, id);
        for (const cc of c.calendars) await this.stopCalendar(c.provider, c.status === CalendarConnectionStatus.ACTIVE ? c.composio_account_id : null, cc.id, cc.external_id).catch((err) => this.logger.warn(`disconnect ${cc.id}: ${(err as Error).message}`));
        const externals = c.calendars.map((cc) => cc.calendar_id).filter((x): x is string => !!x);
        if (externals.length) await this.prisma.calendar.updateMany({ where: { id: { in: externals }, kind: CalendarKind.EXTERNAL }, data: { archived_at: new Date() } });
        for (const t of c.composio_trigger_ids) await this.composio.deleteTrigger(t);
        if (c.composio_account_id) await this.composio.deleteAccount(c.composio_account_id).catch((err) => this.logger.warn(`composio delete: ${(err as Error).message}`));
        await this.prisma.calendarConnection.delete({ where: { id } });
        if (c.membership_id) await this.sync.ensureDefaultTarget(c.organization_id, c.membership_id);
        await this.audit.record(ctx, 'calendar.connection.disconnected', { resource_type: 'calendar_connection', resource_id: id, metadata: { provider: c.provider, account: c.account_email } });
        this.events.publish(ctx, { event_key: 'calendar.connection_disconnected', module: ModuleKey.CALENDAR, entity_kind: 'calendar_connection', entity_id: id, payload: { provider: c.provider, account_email: c.account_email } });
        return { success: true };
    }

    // ------------------------------------------------------------------ webhooks

    /** Composio trigger / account events: provider changes start a pull; expired accounts need reconnecting. */
    async onWebhook(body: { type?: string; metadata?: { connected_account_id?: string }; data?: { connected_account_id?: string; id?: string } }) {
        const account = body.metadata?.connected_account_id ?? body.data?.connected_account_id ?? (body.type?.startsWith('composio.connected_account') ? body.data?.id : undefined);
        if (!account) return { ok: true };
        const c = await this.prisma.calendarConnection.findUnique({ where: { composio_account_id: account }, select: { id: true } });
        if (!c) return { ok: true };
        if (body.type === 'composio.connected_account.expired') {
            await this.prisma.calendarConnection.update({ where: { id: c.id }, data: { status: CalendarConnectionStatus.ERROR, last_error: 'The authorization expired. Reconnect the account.', last_error_at: new Date() } });
            return { ok: true };
        }
        this.sync.enqueue(c.id, { pull: true, delay: 2_000 });
        return { ok: true };
    }
}
