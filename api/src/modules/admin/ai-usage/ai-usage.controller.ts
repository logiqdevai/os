import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AiUsageService } from './ai-usage.service';
import { AiUsageEventQuery, AiUsageEventQuerySchema, AiUsageOverviewQuery, AiUsageOverviewQuerySchema } from './dto/ai-usage-query.schema';

@ApiTags('Admin · AI usage')
@ApiBearerAuth()
@Controller('ai-usage')
@UseGuards(JwtGuard, PermissionsGuard)
export class AiUsageController {
    constructor(private readonly usage: AiUsageService) { }

    @Get('overview')
    @RequirePermission('organizations.ai_usage.read')
    @ApiOperation({
        summary: 'AI usage overview',
        description: [
            'Statistics of every AI call made on the organization\'s own provider keys (OpenAI, Anthropic, TypeSafe) in a period (default: the last 30 days): totals (calls, failures, calls blocked by the spend limit, tokens, estimated cost in USD, latency, members) and the same totals for the previous period of equal length.',
            '',
            'Also returns a time series (hourly for periods up to 2 days, otherwise daily, in `tz`) with a per-feature split, and breakdowns by feature, app, model, channel, operation and actor (members, service accounts, API keys, background work), a weekday × hour heatmap, the latency distribution, the records that used the most AI, the most frequent errors, and each AI connection\'s monthly spend limit, month-to-date spend and month-end projection.',
            '',
            'Filter by `feature`, `module`, `channel`, `membership_id`, `provider` and `model`. Costs are estimates from public model prices; calls to models without a known price count as calls without cost. Prompts and outputs are never stored.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AiUsageOverviewQuerySchema)) query: AiUsageOverviewQuery) {
        return this.usage.overview(ctx, query);
    }

    @Get('events')
    @RequirePermission('organizations.ai_usage.read')
    @ApiOperation({
        summary: 'List AI calls',
        description: [
            'Returns a page of AI calls, newest first (sort by `created_at`, `cost_micros`, `latency_ms`, `input_tokens` or `output_tokens`). Each call has its feature, app, operation, outcome (`SUCCEEDED`, `FAILED`, `BLOCKED`) and error, provider and model, channel, the member / service account / API key it was made for, the MCP tool and automation run that made it, the record it was about (with its title), tokens (input, output, cache reads and writes), estimated cost in USD and latency.',
            '',
            'Same filters as the overview, plus `status`, `operation` and `record_type` / `record_id`; `search` matches the model, feature, MCP tool and error message.',
        ].join('\n'),
    })
    events(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AiUsageEventQuerySchema)) query: AiUsageEventQuery) {
        return this.usage.events(ctx, query);
    }
}
