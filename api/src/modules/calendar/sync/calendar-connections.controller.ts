import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ComposioClient } from '@/integrations/composio/composio.client';
import { CalendarConnectionsService } from './calendar-connections.service';
import { CalendarSyncService } from './calendar-sync.service';
import { ConnectCalendarDto, UpdateConnectionCalendarDto, UpdateConnectionDto } from './dto/calendar-connection.dto';

const SYNC = ['calendar.sync.manage_own', 'calendar.sync.manage'];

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
    @ApiOperation({ summary: 'My connected calendar accounts (and organization ones with calendar.sync.manage)' })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.connections.list(ctx);
    }

    @Get('conferencing')
    @RequireAnyPermission('calendar.events.create')
    @ApiOperation({ summary: 'Video meetings I can create on events (Google Meet / Teams through my connected calendars)' })
    conferencing(@CurrentOrg() ctx: OrgContext) {
        return this.sync.conferencingOptions(ctx);
    }

    @Get(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Connection detail with its calendars and recent sync runs' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.findOne(ctx, id);
    }

    @Post()
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Start connecting Google Calendar or Microsoft 365; open redirect_url to sign in' })
    connect(@CurrentOrg() ctx: OrgContext, @Body() dto: ConnectCalendarDto) {
        return this.connections.connect(ctx, dto);
    }

    @Post(':id/complete')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Finish connecting after sign-in: confirms the account, finds its calendars and runs the first sync' })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.complete(ctx, id);
    }

    @Patch(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Connection settings: sync on/off, reminders, items pushed to the default calendar' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateConnectionDto) {
        return this.connections.update(ctx, id, dto);
    }

    @Patch(':id/calendars/:calendarId')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'One remote calendar: sync on/off, direction, free/busy only, default calendar' })
    updateCalendar(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('calendarId', ParseUUIDPipe) calendarId: string, @Body() dto: UpdateConnectionCalendarDto) {
        return this.connections.updateCalendar(ctx, id, calendarId, dto);
    }

    @Post(':id/sync')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Sync now (full)' })
    syncNow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.syncNow(ctx, id);
    }

    @Delete(':id')
    @RequireAnyPermission(...SYNC)
    @ApiOperation({ summary: 'Disconnect: removes synced copies on both sides and the stored authorization' })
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

    @ApiOperation({ summary: 'Receive Composio webhooks (public, signature verified)' })
    @Post()
    @Public()
    @HttpCode(200)
    @ApiExcludeEndpoint()
    receive(@Req() req: RawBodyRequest<Request>, @Body() body: Record<string, unknown>) {
        if (!this.composio.verifyWebhook(req.headers, req.rawBody ?? JSON.stringify(body))) throw new UnauthorizedException({ message: 'Invalid signature', code: 'invalid_signature' });
        return this.connections.onWebhook(body);
    }
}
