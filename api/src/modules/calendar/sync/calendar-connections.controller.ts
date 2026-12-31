import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ComposioClient } from '@/integrations/composio/composio.client';
import { CalendarConnectionsService } from './calendar-connections.service';
import { CalendarSyncService } from './calendar-sync.service';
import { ConnectCalendarDto, UpdateConnectionCalendarDto, UpdateConnectionDto } from './dto/calendar-connection.dto';

const SYNC = ['calendar.sync.manage_own', 'calendar.sync.manage'];
const CONNECTION_ID = { name: 'id', description: 'ID of the calendar connection (UUID).' };

/** 19 §7 — Google Calendar / Microsoft 365 connections (personal: calendar.sync.manage_own; organization: calendar.sync.manage). */
@ApiTags('Calendar · Sync')
@ApiBearerAuth()
@Controller('calendar/connections')
@UseGuards(JwtGuard, PermissionsGuard)
export class CalendarConnectionsController {
    constructor(
        private readonly connections: CalendarConnectionsService,
        private readonly sync: CalendarSyncService,
    ) { }

    @Get()
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'List calendar connections',
        description: [
            "Returns your connected Google Calendar and Microsoft 365 accounts and, with `calendar.sync.manage`, the organization's shared connections. Each has its provider, scope (`personal` or `organization`), status, account email, sync settings, last sync and error, latest sync run and remote calendars with their sync settings and whether they are `writable`.",
            '',
            'Also returns `configured` (whether calendar sync is set up on the server), `can_manage_own`, `can_manage_organization` and `push_source_options`, the items that can be pushed to your default calendar. Sign-ins started over an hour ago and never finished are removed first. Disconnected accounts are not listed.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.connections.list(ctx);
    }

    @Get('conferencing')
    @RequireAnyPermission('calendar.events.create')
    @ApiOperation({
        summary: 'Check available video meeting links',
        description: [
            'Returns `{ google_meet, microsoft_teams }`: whether you can request a Google Meet or Microsoft Teams link with `conferencing` on an event.',
            '',
            'A provider is available when you have an active personal connection to it with sync on and at least one remote calendar that is synced, linked to a calendar in the app and not pull-only. Both are `false` when you have no such connection.',
        ].join('\n'),
    })
    conferencing(@CurrentOrg() ctx: OrgContext) {
        return this.sync.conferencingOptions(ctx);
    }

    @Get(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Get a calendar connection',
        description: [
            'Returns one connection as in the list, plus `runs`: its last 10 sync runs with status, start and finish, counts of events pulled, pushed and deleted, conflicts and error.',
            '',
            'You can read your own personal connections (with `calendar.sync.manage_own`) and, with `calendar.sync.manage`, organization connections. Any other connection answers `404` `calendar_connection_not_found`, so IDs do not leak.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.findOne(ctx, id);
    }

    @Post()
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Start connecting a calendar account',
        description: [
            'Starts connecting a `GOOGLE` or `MICROSOFT` account and returns `{ id, redirect_url }`. Send the user to `redirect_url` to sign in with the provider; they come back to the app, which then calls the complete endpoint with `id`.',
            '',
            'Scope `personal` connects your own account; `organization` connects shared calendars and needs `calendar.sync.manage` (`403` `permission_denied`). The connection stays `PENDING_AUTH` until completed and is removed after an hour if never finished. Errors: `503` `calendar_sync_misconfigured`, `502` `calendar_provider_error`. Audited as `calendar.connection.started`.',
        ].join('\n'),
    })
    connect(@CurrentOrg() ctx: OrgContext, @Body() dto: ConnectCalendarDto) {
        return this.connections.connect(ctx, dto);
    }

    @Post(':id/complete')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Complete a calendar connection',
        description: [
            'Finishes connecting after the provider sign-in: confirms the authorization, reads the account email, activates the connection and queues the first full sync in the background. Returns the connection; calling it again once active returns it unchanged.',
            '',
            'While the sign-in is still in progress the connection is returned with `pending: true`; a failed or expired sign-in sets status `ERROR`. Connecting an account that is already connected removes the new connection and answers `400` `calendar_already_connected` with `connection_id`. Other errors: `400` `calendar_connection_not_started`, `404` `calendar_connection_not_found`, `502` `calendar_provider_error`. Audited as `calendar.connection.connected`; emits `calendar.connection_connected`.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.complete(ctx, id);
    }

    @Patch(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Update a calendar connection',
        description: [
            "Updates a connection's settings: `sync_enabled` for the whole account, `sync_reminders` (event reminders travel with events), `push_sources` (items pushed to your default calendar) and `default_direction` for newly found calendars. Returns the connection.",
            '',
            'Turning sync back on reactivates a paused connection and pulls changes; other changes queue an incremental sync. Unknown push sources answer `400` `invalid_push_source`. Answers `404` `calendar_connection_not_found`. Audited as `calendar.connection.updated`.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateConnectionDto) {
        return this.connections.update(ctx, id, dto);
    }

    @Patch(':id/calendars/:calendarId')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Update a synced remote calendar',
        description: [
            'Updates one remote calendar of a connection: sync on or off, `direction`, `free_busy_only` (colleagues see only busy time for events pulled from it), `is_default_target` (where your reminders, calls and follow-ups are pushed) and `calendar_id` (the app calendar it is linked to). Returns the connection.',
            '',
            'Turning sync off removes the copies the app pushed there and the events it pulled. Relinking resets its sync state. Errors: `400` `calendar_read_only` for a two-way or push direction on a read-only calendar, `400` `invalid_default_target` on organization connections, `404` `calendar_not_found`, `404` `calendar_connection_not_found`. Audited as `calendar.connection_calendar.updated`.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    @ApiParam({ name: 'calendarId', description: 'ID of the remote calendar row of this connection (UUID), as listed in its `calendars`.' })
    updateCalendar(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('calendarId', ParseUUIDPipe) calendarId: string, @Body() dto: UpdateConnectionCalendarDto) {
        return this.connections.updateCalendar(ctx, id, calendarId, dto);
    }

    @Post(':id/sync')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Sync a calendar connection now',
        description: [
            'Queues a full sync of a connection right away: changes are pulled from the provider and app events are pushed to it. Returns the connection; follow progress in its latest run.',
            '',
            'Only active connections can sync: `400` `calendar_connection_inactive` asks you to reconnect the account first. Answers `404` `calendar_connection_not_found`. Audited as `calendar.connection.synced`.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    syncNow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.syncNow(ctx, id);
    }

    @Delete(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({
        summary: 'Disconnect a calendar account',
        description: [
            'Disconnects an account and returns `{ success: true }`. The copies the app pushed to the provider are deleted there, events pulled from the provider are removed from the app, the external calendars created for the account are archived, and the stored authorization is deleted.',
            '',
            'For a personal connection, your default push calendar is chosen again from your remaining connections. Answers `404` `calendar_connection_not_found`. Audited as `calendar.connection.disconnected`; emits `calendar.connection_disconnected`.',
        ].join('\n'),
    })
    @ApiParam(CONNECTION_ID)
    disconnect(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.disconnect(ctx, id);
    }
}

/** Composio webhooks (trigger events, expired accounts): public, verified with COMPOSIO_WEBHOOK_SECRET. */
@ApiTags('Calendar · Sync')
@Controller('webhooks/composio')
@UseGuards(JwtGuard)
export class ComposioWebhooksController {
    constructor(
        private readonly connections: CalendarConnectionsService,
        private readonly composio: ComposioClient,
    ) { }

    @ApiOperation({ summary: 'Receive calendar provider webhooks', description: 'Internal endpoint for the integration service: provider changes start a pull and expired authorizations mark the connection as `ERROR`. Public, verified by signature (`401` `invalid_signature`). Excluded from the public reference.' })
    @Post()
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    receive(@Req() req: RawBodyRequest<Request>, @Body() body: Record<string, unknown>) {
        if (!this.composio.verifyWebhook(req.headers, req.rawBody ?? JSON.stringify(body))) throw new UnauthorizedException({ message: 'Invalid signature', code: 'invalid_signature' });
        return this.connections.onWebhook(body);
    }
}
