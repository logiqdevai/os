import { Controller, Delete, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { McpConnectionsService } from './mcp-connections.service';
import { McpConnectionQuery, McpConnectionQuerySchema } from './dto/mcp-connection-query.schema';

/**
 * MCP connections. Self-service for every member (own connections); the service widens to everyone's with
 * organizations.mcp_connections.read (list) / .manage (revoke).
 */
@ApiTags('Admin · MCP')
@ApiBearerAuth()
@Controller('mcp-connections')
@UseGuards(JwtGuard, PermissionsGuard)
export class McpConnectionsController {
    constructor(private readonly connections: McpConnectionsService) { }

    @Get('server')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Get MCP server details',
        description: [
            'Returns what an MCP client needs to connect to this organization: `mcp_url`, the OAuth protected resource and authorization server metadata URLs, `issuer`, the OAuth `scopes`, the access token lifetime in seconds and the refresh token lifetime in days.',
            '',
            '`tools` lists the MCP tools your AI agents would see, given your permissions and enabled modules, with `permission`, `module`, `sensitive`, `read_only` and the effective `mode` (`ALLOW` or `ASK`). Tools set to Never, by the organization policy or by you, are left out.',
        ].join('\n'),
    })
    server(@CurrentOrg() ctx: OrgContext) {
        return this.connections.server(ctx);
    }

    @Get()
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List MCP connections',
        description: [
            "Lists MCP connections: OAuth grants that MCP clients (such as Claude or ChatGPT) hold for members of this organization. You see your own connections; holders of `organizations.mcp_connections.read` see everyone's and can filter by `membership_id`, or pass `mine=true` for their own.",
            '',
            'Active connections are returned by default; `status=revoked` lists revoked ones. `search` matches the client name. Sort with `order_by`: `created_at` (default) or `last_used_at`.',
            '',
            "Each item includes the registered `client`, the `member` and `revoked_by`, `active_sessions` (token pairs that can still be refreshed), `calls_30d`, `is_mine` and `can_revoke`. The top-level `can` object tells whether you can read all connections and revoke anyone's.",
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(McpConnectionQuerySchema)) query: McpConnectionQuery) {
        return this.connections.findAll(ctx, query);
    }

    @Delete(':id')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Revoke an MCP connection',
        description: [
            "Revokes an MCP connection and all its access and refresh tokens at once. The client must go through OAuth authorization again to reconnect. You can revoke your own connections; revoking someone else's requires `organizations.mcp_connections.manage`.",
            '',
            'Revoking an already revoked connection returns it unchanged. Records an `mcp_connection.revoked` audit event and emits `organizations.mcp_connection.revoked`.',
            '',
            '**Errors.** `404` `mcp_connection_not_found` when the connection does not exist or belongs to someone else and you lack `organizations.mcp_connections.read`; `403` `permission_denied` when you can see it but lack the manage permission.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the MCP connection (OAuth grant, UUID).' })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.revoke(ctx, id);
    }
}
