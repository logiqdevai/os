import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ApiActivityService } from './api-activity.service';
import { ApiCallQuerySchema } from './dto/api-call-query.schema';

/**
 * Confirming a parked call stays a human step in the app (an agent must never approve its own sensitive calls).
 * Rejecting one only stops a call, so agents may do it.
 */
@Injectable()
export class ApiActivityMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly activity: ApiActivityService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                name: 'organizations_api_activity_list',
                description: 'List calls made outside the web app: MCP tool calls and REST API requests (filter by channel MCP/API, status, actor kind, operation, API key, service account, date range).',
                permission: 'organizations.api_activity.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'api_call',
                input: ApiCallQuerySchema,
                handler: (ctx, args) => this.activity.findAll(ctx, args),
            },
            {
                name: 'organizations_api_activity_reject',
                description: 'Reject a sensitive MCP tool call parked in AWAITING_CONFIRMATION: the tool never runs and its saved arguments are discarded. You must hold the permission the tool requires. Confirming a parked call is done by a person in the app.',
                permission: 'organizations.api_activity.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'api_call',
                sensitive: true,
                input: z.object({ id: z.string().uuid().describe('ID of the logged call.') }),
                handler: (ctx, args) => this.activity.reject(ctx, args.id),
            },
        ]);
    }
}
