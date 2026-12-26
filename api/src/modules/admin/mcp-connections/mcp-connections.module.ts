import { Module } from '@nestjs/common';
import { McpModule } from '@/core/mcp/mcp.module';
import { McpConnectionsController } from './mcp-connections.controller';
import { McpConnectionsService } from './mcp-connections.service';
import { McpConnectionsMcp } from './mcp-connections.mcp';

@Module({
    imports: [McpModule],
    controllers: [McpConnectionsController],
    providers: [McpConnectionsService, McpConnectionsMcp],
})
export class McpConnectionsModule { }
