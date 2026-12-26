import { Module } from '@nestjs/common';
import { McpModule } from '@/core/mcp/mcp.module';
import { ApiActivityController } from './api-activity.controller';
import { ApiActivityService } from './api-activity.service';
import { ApiActivityMcp } from './api-activity.mcp';

/** Agent & API activity. Confirmation is a human-only step, so there is deliberately no MCP tool for confirm / reject. */
@Module({
    imports: [McpModule],
    controllers: [ApiActivityController],
    providers: [ApiActivityService, ApiActivityMcp],
})
export class ApiActivityModule { }
