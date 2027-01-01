import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CalendarConnectionsService } from './calendar-connections.service';
import { ConnectCalendarSchema, UpdateConnectionCalendarSchema, UpdateConnectionSchema } from './dto/calendar-connection.dto';

/** MCP adapter for 19 §7 calendar connections — same service methods and checks as REST. */
@Injectable()
export class CalendarSyncMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly connections: CalendarConnectionsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.CALENDAR;
        this.registry.registerMany([
            {
                name: 'calendar_connections_read',
                description: 'My connected Google Calendar / Microsoft 365 accounts (and organization ones when allowed): calendars, sync settings, last sync.',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection',
                input: z.object({}),
                handler: (ctx) => this.connections.list(ctx),
            },
            {
                name: 'calendar_connections_get',
                description: 'One calendar connection as in calendar_connections_read, plus runs: its last 10 sync runs (status, counts pulled / pushed / deleted, conflicts, error).',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, { id }) => this.connections.findOne(ctx, id),
            },
            {
                name: 'calendar_connections_connect',
                description: 'Start connecting Google Calendar (GOOGLE) or Microsoft 365 (MICROSOFT). Returns redirect_url: the person must open it to sign in; the app finishes the connection when they come back.',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection', sensitive: true,
                input: ConnectCalendarSchema,
                handler: (ctx, args) => this.connections.connect(ctx, args),
            },
            {
                name: 'calendar_connections_update',
                description: 'Change a connection: sync_enabled, sync_reminders, push_sources (attended_events, message_reminders, crm_follow_ups, crm_calls).',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection',
                input: UpdateConnectionSchema,
                handler: (ctx, { id, ...dto }) => this.connections.update(ctx, id, dto),
            },
            {
                name: 'calendar_connections_update_calendar',
                description: 'Change one calendar of a connection (calendar_row_id from calendar_connections_read): sync_enabled, direction (TWO_WAY, PULL_ONLY, PUSH_ONLY), free_busy_only, is_default_target.',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection',
                input: UpdateConnectionCalendarSchema,
                handler: (ctx, { id, calendar_row_id, ...dto }) => this.connections.updateCalendar(ctx, id, calendar_row_id, dto),
            },
            {
                name: 'calendar_connections_sync',
                description: 'Sync a connected calendar account now.',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, { id }) => this.connections.syncNow(ctx, id),
            },
            {
                name: 'calendar_connections_disconnect',
                description: 'Disconnect a calendar account: synced copies are removed on both sides.',
                permission: 'calendar.sync.manage_own', any_permissions: ['calendar.sync.manage'], module: M, resource_type: 'calendar_connection', sensitive: true,
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, { id }) => this.connections.disconnect(ctx, id),
            },
        ]);
    }
}
