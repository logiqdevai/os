import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SupportAnalyticsService } from './analytics.service';
import { AnalyticsQuery, AnalyticsQuerySchema } from './dto/analytics-query.schema';

@ApiTags('Support · Analytics')
@ApiBearerAuth()
@Controller('support/analytics')
@UseGuards(JwtGuard, PermissionsGuard)
export class SupportAnalyticsController {
    constructor(private readonly analytics: SupportAnalyticsService) { }

    @Get('overview')
    @RequirePermission('support.analytics.read')
    @ApiOperation({
        summary: 'Get support analytics',
        description: [
            'Returns support performance for a period, by default the last 30 days: ticket and conversation volume, first response and resolution times (average and median, in minutes), SLA compliance per metric, CSAT, open backlog by priority, a daily created-versus-resolved series and breakdowns by source, priority and category.',
            '',
            'Tickets are counted by creation date for volume and first response, by resolution date for resolution times, and SLA timers by completion date. Merged tickets are excluded. Up to 20,000 rows per measure are read.',
            '',
            '**Scope.** Ticket figures cover only the tickets your scope on `support.analytics.read` includes. With organization-wide scope (`org_wide: true`) the response also has `agents`: the top 20 agents by resolved tickets, with assigned count and median first response.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AnalyticsQuerySchema)) q: AnalyticsQuery) {
        return this.analytics.overview(ctx, q);
    }
}
