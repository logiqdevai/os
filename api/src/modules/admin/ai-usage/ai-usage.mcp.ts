import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { AiUsageService } from './ai-usage.service';
import { AiUsageEventQuerySchema, AiUsageOverviewQuerySchema } from './dto/ai-usage-query.schema';

/** Read-only AI usage tools (Admin → AI usage). */
@Injectable()
export class AiUsageMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly usage: AiUsageService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                name: 'organizations_ai_usage_read',
                description: 'AI usage statistics for a period (default last 30 days): calls, failures, tokens, estimated cost (USD), latency, trend vs the previous period, daily series, and breakdowns by feature, app, model, channel and person, plus spend limits with the month-end projection. Filter by feature, module, channel, member, provider, model.',
                permission: 'organizations.ai_usage.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'ai_usage',
                input: AiUsageOverviewQuerySchema,
                handler: (ctx, args) => this.usage.overview(ctx, args),
            },
            {
                name: 'organizations_ai_usage_events_list',
                description: 'List individual AI calls (newest first) with feature, outcome, model, person, channel, record, tokens, cost and latency. Filter by period, feature, module, status (SUCCEEDED, FAILED, BLOCKED), channel, member, provider, model, operation or record.',
                permission: 'organizations.ai_usage.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'ai_usage_event',
                input: AiUsageEventQuerySchema,
                handler: (ctx, args) => this.usage.events(ctx, args),
            },
        ]);
    }
}
