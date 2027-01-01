import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ReleasesService } from '../services/releases.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ReleaseQuery, ReleaseQuerySchema } from '../dto/task-query.schema';
import { CreateDeploymentDto, CreateReleaseDto, ReleaseTasksDto, UpdateReleaseDto } from '../dto/task-config.dto';

/** 06 §9 — releases and deployments. */
@ApiTags('Tasks · Releases')
@ApiBearerAuth()
@Controller('releases')
@UseGuards(JwtGuard, PermissionsGuard)
export class ReleasesController {
    constructor(private readonly releases: ReleasesService) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List releases',
        description: 'Returns a paginated list of releases, ordered by target date (releases without one first), with their team, project, the five latest deployments and `progress` (`total` and `done` tasks, counting only the tasks you can see). Filter by `team_id`, `project_id` and `status`; `search` matches the name and version.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ReleaseQuerySchema)) q: ReleaseQuery) {
        return this.releases.list(ctx, q);
    }

    @Get(':id')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Get a release',
        description: 'Returns a release with its team, project, notes, all deployments (newest first) and the non-archived tasks in it that you can see, most recently completed first. `404` `release_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.releases.get(ctx, id);
    }

    @Post()
    @RequirePermission('tasks.releases.manage')
    @ApiOperation({
        summary: 'Create a release',
        description: 'Creates a release, optionally for a team, project and milestone, with a version, target date and Markdown notes. Creating it directly as `RELEASED` sets `released_at`. `customer_visible` releases can be shown to customers. Records `release.created` and publishes `tasks.release.created`. `400` `reference_not_found` for an unknown team, project or milestone.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateReleaseDto) {
        return this.releases.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Update a release',
        description: [
            'Changes the fields you send. Setting `status` to `RELEASED` marks the release as shipped: it sets `released_at`, records `release.released` and publishes `tasks.release.released` (shown in the activity feed, and to customers when the release is customer-visible). Moving to any other status clears `released_at`.',
            '',
            'Editing `notes` here turns published notes back into a draft until they are published again.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReleaseDto) {
        return this.releases.update(ctx, id, dto);
    }

    @Post(':id/tasks')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Add tasks to a release',
        description: 'Puts tasks in the release (a task belongs to one release at a time, so this moves it from any other). You need edit access to every task; otherwise nothing changes and the answer is `400` `task_not_found`. Returns `{ updated }` and records `release.tasks_added`.',
    })
    addTasks(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReleaseTasksDto) {
        return this.releases.setTasks(ctx, id, dto, true);
    }

    @Post(':id/tasks/remove')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Remove tasks from a release',
        description: 'Takes tasks out of the release; tasks that are not in it are left alone. You need edit access to every task (`400` `task_not_found` otherwise). Returns `{ updated }` and records `release.tasks_removed`.',
    })
    removeTasks(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReleaseTasksDto) {
        return this.releases.setTasks(ctx, id, dto, false);
    }

    @Post(':id/deployments')
    @RequirePermission('tasks.releases.manage')
    @ApiParam({ name: 'id', description: 'ID of the release (UUID).' })
    @ApiOperation({
        summary: 'Record a deployment',
        description: 'Records a deployment of the release to an environment such as `production`, with an optional status, URL, external reference (for example a CI run id) and notes. A finished status (`SUCCEEDED`, `FAILED`, `ROLLED_BACK`) sets `deployed_at`. Records `release.deployment_recorded` and publishes `tasks.release.deployment_recorded`, so CI pipelines can report deployments through the API.',
    })
    deploy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateDeploymentDto) {
        return this.releases.addDeployment(ctx, id, dto);
    }
}
