import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { McpConnectionsService } from './mcp-connections.service';
import { McpConnectionQuerySchema } from './dto/mcp-connection-query.schema';

/** Read-only: revoking a connection stays a human step in the app. */
@Injectable()
export class McpConnectionsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly connections: McpConnectionsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                name: 'organizations_mcp_connections_list',
                description: 'List MCP connections (OAuth-connected MCP clients) of the organization: client, member, last use, active sessions, calls in 30 days.',
                permission: 'organizations.mcp_connections.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'mcp_oauth_grant',
                input: McpConnectionQuerySchema,
                handler: (ctx, args) => this.connections.findAll(ctx, args),
            },
        ]);
    }
}
