import { Injectable, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { AuditLogService } from './audit-log.service';
import { ModuleKey } from 'generated/prisma';
import { AuditQuerySchema } from './dto/audit-log-query.schema';

@Injectable()
export class AuditLogMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly audit: AuditLogService) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'audit_event', permission: 'organizations.audit.read' } as const;
        this.registry.registerMany([
            {
                ...base,
                name: 'organizations_audit_read',
                description: 'Search the audit log (event type, actor, resource, outcome, date range).',
                input: AuditQuerySchema,
                handler: (ctx, a) => this.audit.findAll(ctx, a),
            },
            {
                ...base,
                name: 'organizations_audit_events_get',
                description: 'Get one audit event with its actor, resource, before/after values and request details. Find ids with organizations_audit_read.',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, a) => this.audit.findOne(ctx, a.id),
            },
            {
                ...base,
                name: 'organizations_audit_event_types_list',
                description: 'List the audit event types that can be used as the event type filter of organizations_audit_read.',
                input: z.object({}),
                handler: async () => this.audit.types(),
            },
        ]);
    }
}
