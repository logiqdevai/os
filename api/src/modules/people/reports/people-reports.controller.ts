import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { P } from '../common/people.utils';
import { PeopleReportsService } from './people-reports.service';
import { CapacityService } from '../capacity/capacity.service';
import { CapacityQuery, CapacityQuerySchema } from '../capacity/dto/capacity-query.schema';

@ApiTags('People · Reports')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class PeopleReportsController {
    constructor(private readonly reports: PeopleReportsService, private readonly capacity: CapacityService) { }

    @Get('reports/overview')
    @RequireAnyPermission(P.read, P.leaveReadAll, P.attReadAll, P.capacity, P.perfReadAll)
    @ApiOperation({
        summary: 'Get the People overview',
        description: [
            'Returns the People dashboard in one call. Each block is computed live over the employees in the scope of its own permission and is `null` when you lack that permission:',
            '',
            '- `headcount` (`employees.employees.read`): active count, counts by status, by employment type and by department, hires and leavers in the last 90 days, onboarding and offboarding counts;',
            '- `leave` (`employees.leave.read_all`): up to 20 people out today, pending requests and approved leave starting in the next 14 days;',
            '- `attendance` (`employees.attendance.read_all`): clocked in now, late today, and worked and overtime minutes over the last 7 days;',
            '- `capacity` (`employees.capacity.read`): this week\'s available, planned and logged hours, allocation percent and the number of overloaded and underutilized people, from the last capacity calculation (`computed: false` when none exists yet);',
            '- `performance` (`employees.performance.read_all`): progress of the active review cycle by review status;',
            '- `celebrations` (`employees.directory.read`): up to 12 work anniversaries in the next 30 days, plus birthdays when you hold `employees.personal_data.read`.',
            '',
            'No compensation figures are included.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext) {
        return this.reports.overview(ctx);
    }

    @Get('capacity')
    @RequirePermission(P.capacity)
    @ApiOperation({
        summary: 'Get weekly capacity',
        description: [
            'Returns capacity per employee and week for 1–12 weeks starting on the Monday of `from` (default: this week), for active, onboarding, on-leave and offboarding employees in your `employees.capacity.read` scope (at most 300, sorted by name).',
            '',
            'For each week:',
            '',
            '- `available_hours` = scheduled hours from the work schedule − holiday hours − approved leave hours;',
            '- `planned_hours` from project allocations (spread over the allocation period, or a percentage of scheduled hours), with a per-project `breakdown`;',
            '- `logged_hours` from time entries;',
            '- `allocation_percent` (planned ÷ available), `utilization_percent` (logged ÷ available), the target utilization and a `status`: `OVERLOADED` above the overload threshold, `UNDERUTILIZED` below the underutilized threshold, otherwise `BALANCED` (thresholds from HR settings, returned in `thresholds`).',
            '',
            'Filter by `team_id` (department or team membership), `branch_id`, `employee_id`, or `status` (keeps employees with at least one week in that status). `totals` sums the hours of all returned rows. Each computed week is also stored as a capacity snapshot that the overview and other modules read.',
        ].join('\n'),
    })
    weeks(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CapacityQuerySchema)) query: CapacityQuery) {
        return this.capacity.weeks(ctx, query);
    }
}
