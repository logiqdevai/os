import { Module } from '@nestjs/common';
import { McpModule } from '@/core/mcp/mcp.module';
import { McpConnectionsController } from './mcp-connections.controller';
import { McpConnectionsService } from './mcp-connections.service';
import { McpConnectionsMcp } from './mcp-connections.mcp';
import { McpToolPermissionsController } from './mcp-tool-permissions.controller';

/** MCP connections (OAuth grants) and MCP tool permissions (01 §75). McpToolPermissionsService is global (PlatformModule). */
@Module({
    imports: [McpModule],
    controllers: [McpConnectionsController, McpToolPermissionsController],
    providers: [McpConnectionsService, McpConnectionsMcp],
})
export class McpConnectionsModule { }
