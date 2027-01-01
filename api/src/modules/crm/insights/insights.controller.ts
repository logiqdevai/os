import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CrmInsightsService } from './insights.service';
import { DashboardQuery, DashboardQuerySchema, ForecastQuery, ForecastQuerySchema } from './dto/insights-query.schema';

@ApiTags('CRM · Dashboard & forecast')
@ApiBearerAuth()
@Controller('crm')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmInsightsController {
    constructor(private readonly insights: CrmInsightsService) { }

    @Get('dashboard')
    @RequirePermission('crm.dashboards.read')
    @ApiOperation({
        summary: 'Get the CRM dashboard',
        description: [
            'Returns the headline sales figures, computed on the server for the deals and leads in your `crm.dashboards.read` scope (archived and merged records excluded).',
            '',
            '- `kpis`: open deals, pipeline value, weighted value (value × deal or stage probability), deals won and lost this month, won value this month, 90-day win rate (won ÷ (won + lost), in %), 90-day average won deal, 90-day lead conversion rate and new leads this month.',
            '- `pipeline`: open deal count and value per open stage of the selected (or default) pipeline.',
            '- `won_by_month`: won deals for the last six months.',
            '- `closing_soon`: the six open deals with the nearest expected close date, flagged `is_overdue` when past.',
            '- `my_activities`: your next six planned activities, or `null` without `crm.activities.read`.',
            '',
            'Money figures are `null` and `financials_hidden` is `true` unless you hold `crm.financials.read`.',
        ].join('\n'),
    })
    dashboard(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DashboardQuerySchema)) query: DashboardQuery) {
        return this.insights.dashboard(ctx, query);
    }

    @Get('forecast')
    @RequirePermission('crm.forecast.read')
    @ApiOperation({
        summary: 'Get the sales forecast',
        description: [
            'Groups open deals in your `crm.forecast.read` scope by expected close month, starting with the current month, for `months` months (default 6).',
            '',
            'Each bucket has `count`, `total`, `weighted` (value × probability), totals per forecast category (`commit`, `best_case`, and `pipeline` for everything else), the value and count of deals already won in that month, and up to 25 of its deals. Extra buckets collect deals past their close date (`overdue`, only when non-empty), beyond the range (`later`) and without a close date (`no_date`). `totals` sums all buckets.',
            '',
            'Money figures are `null` and `financials_hidden` is `true` unless you hold `crm.financials.read`.',
        ].join('\n'),
    })
    forecast(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ForecastQuerySchema)) query: ForecastQuery) {
        return this.insights.forecast(ctx, query);
    }
}
