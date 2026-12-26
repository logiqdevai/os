import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ApiActivityService } from './api-activity.service';
import { ApiCallQuerySchema } from './dto/api-call-query.schema';

/** Read-only: confirming or rejecting a parked call stays a human step in the app. */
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
        ]);
    }
}
