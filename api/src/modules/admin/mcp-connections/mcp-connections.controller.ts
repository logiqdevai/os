import { Controller, Delete, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({ summary: 'MCP endpoint, OAuth discovery URLs and the tools visible to the caller' })
    server(@CurrentOrg() ctx: OrgContext) {
        return this.connections.server(ctx);
    }

    @Get()
    @RequireOrgMember()
    @ApiOperation({ summary: 'MCP connections (OAuth grants): own, or everyone\'s with organizations.mcp_connections.read' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(McpConnectionQuerySchema)) query: McpConnectionQuery) {
        return this.connections.findAll(ctx, query);
    }

    @Delete(':id')
    @RequireOrgMember()
    @ApiOperation({ summary: 'Revoke an MCP connection and all its tokens (own, or anyone\'s with organizations.mcp_connections.manage)' })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.connections.revoke(ctx, id);
    }
}
