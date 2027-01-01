import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CsatService } from './csat.service';
import { CsatQuery, CsatQuerySchema } from './dto/csat-query.schema';

@ApiTags('Support · CSAT')
@ApiBearerAuth()
@Controller('support/csat')
@UseGuards(JwtGuard, PermissionsGuard)
export class CsatController {
    constructor(private readonly csat: CsatService) { }

    @Get('summary')
    @RequirePermission('support.csat.read')
    @ApiOperation({
        summary: 'Get the CSAT summary',
        description: [
            'Returns customer satisfaction figures for submitted ratings in the period: number of `responses`, `requested` surveys, `response_rate` (percent), `average` rating, `csat_percent` (share of ratings of 4 or 5) and the `distribution` over ratings 1 to 5. It also tells whether CSAT is enabled and which scale is used.',
            '',
            '**Scope.** With organization-wide scope you see every rating; otherwise ratings of tickets in your teams, branches or customers, plus ratings about you. `by_agent` (average and count per agent) is filled only when you also hold `support.analytics.read` with organization-wide CSAT scope; filtering by another agent also needs `support.analytics.read`.',
        ].join('\n'),
    })
    summary(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CsatQuerySchema)) q: CsatQuery) {
        return this.csat.summary(ctx, q);
    }

    @Get('ratings')
    @RequirePermission('support.csat.read')
    @ApiOperation({
        summary: 'List CSAT ratings',
        description: 'Returns a paginated list of submitted ratings, newest first, each with its rating, comment, the ticket (with customer) or conversation it is about, the agent and the contact. Filter by period, agent, customer and rating. The same scope rules as the summary apply: without organization-wide scope you see ratings of tickets in your teams, branches or customers and ratings about you.',
    })
    ratings(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CsatQuerySchema)) q: CsatQuery) {
        return this.csat.ratings(ctx, q);
    }
}
