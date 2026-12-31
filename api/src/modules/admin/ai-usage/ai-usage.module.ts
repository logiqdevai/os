import { Module } from '@nestjs/common';
import { McpModule } from '@/core/mcp/mcp.module';
import { AiUsageController } from './ai-usage.controller';
import { AiUsageService } from './ai-usage.service';
import { AiUsageMcp } from './ai-usage.mcp';

/** Admin → AI usage (01 §157): statistics and the list of AI calls (AiUsageEvent). Read-only. */
@Module({
    imports: [McpModule],
    controllers: [AiUsageController],
    providers: [AiUsageService, AiUsageMcp],
})
export class AiUsageModule { }
