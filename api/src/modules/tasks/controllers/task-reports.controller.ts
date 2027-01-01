import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { TaskReportsService } from '../services/task-reports.service';
import { TaskReportQuery, TaskReportQuerySchema } from '../dto/task-reports.schema';

/** 06 §11 — reports. Registered before TasksController so `/tasks/reports` is not read as a task key. */
@ApiTags('Tasks · Reports')
@ApiBearerAuth()
@Controller('tasks/reports')
@UseGuards(JwtGuard, PermissionsGuard)
export class TaskReportsController {
    constructor(private readonly reports: TaskReportsService) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'Get task flow metrics',
        description: [
            'Returns delivery metrics for the tasks you can see, optionally for one `team_id` or `project_id`, over a date range (default: the last 8 weeks, at most one year):',
            '',
            '- `totals`: tasks created and completed in the range, open, overdue and blocked now, median lead time (created to done) and median and average cycle time (first moved to in progress to done), in days, and throughput per week',
            '- `weekly`: created, completed and median times per week (weeks start on Monday)',
            '- `by_assignee`, `by_priority`, `by_label` (top 20): completed in the range and open now',
            "- `burnup`: daily scope and completed tasks and points for `cycle_id`, or the team's active cycle; `null` without either",
            '',
            'Numbers are computed from task dates and status history. `truncated` is `true` when more than 10,000 tasks matched. **Errors.** `400` `report_range_invalid`, `400` `report_range_too_long`, `404` `cycle_not_found`.',
        ].join('\n'),
    })
    report(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskReportQuerySchema)) query: TaskReportQuery) {
        return this.reports.report(ctx, query);
    }
}
