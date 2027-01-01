import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { McpConnectionsService } from './mcp-connections.service';
import { McpConnectionQuerySchema } from './dto/mcp-connection-query.schema';

/**
 * MCP connections. The REST endpoints are open to every member (`@RequireOrgMember`); the tools use
 * `platform.help.read`, the key every member role holds, and the service narrows to own connections unless the caller
 * holds organizations.mcp_connections.read / .manage. MCP tool permissions and policy stay REST-only by design.
 */
@Injectable()
export class McpConnectionsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly connections: McpConnectionsService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.ADMINISTRATION, resource_type: 'mcp_oauth_grant' } as const;
        this.registry.registerMany([
            {
                ...base,
                name: 'organizations_mcp_connections_list',
                description: 'List MCP connections (OAuth-connected MCP clients) of the organization: client, member, last use, active sessions, calls in 30 days.',
                permission: 'organizations.mcp_connections.read',
                input: McpConnectionQuerySchema,
                handler: (ctx, args) => this.connections.findAll(ctx, args),
            },
            {
                ...base,
                name: 'organizations_mcp_server_get',
                description: 'Get the MCP server details of this organization (MCP URL, OAuth metadata, scopes, token lifetimes) and the tools your AI agents can see with their effective mode (ALLOW or ASK).',
                permission: 'platform.help.read',
                input: z.object({}),
                handler: (ctx) => this.connections.server(ctx),
            },
            {
                ...base,
                name: 'organizations_mcp_connections_revoke',
                description: 'Revoke an MCP connection and all its tokens; the client must authorize again to reconnect. You can revoke your own connections; someone else\'s needs organizations.mcp_connections.manage.',
                permission: 'platform.help.read',
                sensitive: true,
                input: z.object({ id: z.string().uuid().describe('ID of the MCP connection (OAuth grant).') }),
                handler: (ctx, args) => this.connections.revoke(ctx, args.id),
            },
        ]);
    }
}
