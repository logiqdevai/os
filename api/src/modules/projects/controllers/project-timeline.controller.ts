import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProjectTimelineService } from '../services/project-timeline.service';
import { PortfolioTimelineQuery, PortfolioTimelineQuerySchema, ProjectTimelineQuery, ProjectTimelineQuerySchema } from '../dto/project-timeline.schema';

/**
 * 05 §24–26 — Gantt data. Registered before ProjectsController so `/projects/timeline` is not read as a project id.
 * Rescheduling uses the owning PATCH endpoints (project, milestone, workstream, task) and their permission keys.
 */
@ApiTags('Projects · Timeline')
@ApiBearerAuth()
@Controller('projects')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectTimelineController {
    constructor(private readonly timeline: ProjectTimelineService) { }

    @Get('timeline')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get the portfolio timeline',
        description: [
            'Returns Gantt data for up to 300 non-archived projects you can see, ordered by planned start (undated last): each project with its dates, status, health, progress, customer and owner, plus flat lists of their `milestones`, non-archived `workstreams` and `dependencies` that are not cancelled.',
            '',
            'Completed, cancelled and archived-category projects are hidden unless `include_closed=true`. Filter with `company_id`, `owner_id` (accepts `me`) and `search` (name or code).',
            '',
            'This endpoint is read-only. To reschedule, update the project, milestone or workstream (or the task) through its own endpoint. Undated items are returned without dates; nothing is guessed.',
        ].join('\n'),
    })
    portfolio(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortfolioTimelineQuerySchema)) query: PortfolioTimelineQuery) {
        return this.timeline.portfolio(ctx, query);
    }

    @Get(':projectId/timeline')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a project timeline',
        description: [
            'Returns Gantt data for one project: the `project` dates, its `milestones`, non-archived `workstreams`, `dependencies` that are not cancelled, up to 500 dated `tasks` (with a start or due date), the blocking `task_dependencies` between those tasks, and up to 100 `unscheduled_tasks` that have no dates.',
            '',
            'Tasks are included only when you hold `tasks.tasks.read`, and only the tasks inside your task scope; `tasks_visible` tells you whether tasks were included. Done and cancelled tasks are hidden unless `include_done=true`. Each task has its identifier, status, assignees, workstream and milestone.',
            '',
            'This endpoint is read-only: reschedule through the owning project, milestone, workstream or task endpoints.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    project(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Query(new ZodValidationPipe(ProjectTimelineQuerySchema)) query: ProjectTimelineQuery) {
        return this.timeline.project(ctx, projectId, query);
    }
}
