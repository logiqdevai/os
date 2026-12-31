import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { boolish } from '@/shared/utils/pagination/pagination.utils';
import { TaskConfigService } from '../services/task-config.service';
import { CyclesService } from '../services/cycles.service';
import { ReleasesService } from '../services/releases.service';
import {
    ArchiveTaskStatusDto,
    CompleteCycleDto,
    CreateCycleDto,
    CreateDeploymentDto,
    CreateReleaseDto,
    CreateTaskLabelDto,
    CreateTaskStatusDto,
    CreateTaskTypeDto,
    ReleaseTasksDto,
    ReorderStatusesDto,
    UpdateCycleDto,
    UpdateReleaseDto,
    UpdateTaskLabelDto,
    UpdateTaskStatusDto,
    UpdateTaskTypeDto,
} from '../dto/task-config.dto';
import { CycleQuery, CycleQuerySchema, ReleaseQuery, ReleaseQuerySchema, StatusQuery, StatusQuerySchema } from '../dto/task-query.schema';

const ArchivedSchema = z.object({ include_archived: boolish.describe('`true` to include archived items.') });
type Archived = z.infer<typeof ArchivedSchema>;

/** 06 §3 — workflows (statuses per team), task types and labels. Reading is open to task readers; changes need tasks.workflows.manage. */
@ApiTags('Tasks · Setup')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class TaskConfigController {
    constructor(private readonly config: TaskConfigService) { }

    @Get('task-statuses')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List workflow statuses',
        description: "Returns the statuses of one workflow in board order, each with its category, color, default flag, allowed transitions and the number of tasks using it. Send `team_id` for a team's workflow, or omit it (or send `none`) for the organization-wide workflow used by tasks without a team. A workflow without statuses gets the default set on first use. Archived statuses are included with `include_archived=true`. `404` `team_not_found`.",
    })
    statuses(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(StatusQuerySchema)) q: StatusQuery) {
        return this.config.listStatuses(ctx, q.team_id && q.team_id !== 'none' ? q.team_id : null, !!q.include_archived);
    }

    @Get('task-statuses/workflows')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List all workflows',
        description: 'Returns every active team (with its `task_key`) together with the statuses of its workflow, plus the organization-wide workflow with `team: null` at the end. Useful when tasks of several teams are shown or edited together.',
    })
    workflows(@CurrentOrg() ctx: OrgContext) {
        return this.config.workflows(ctx);
    }

    @Post('task-statuses')
    @RequirePermission('tasks.workflows.manage')
    @ApiOperation({
        summary: 'Create a workflow status',
        description: [
            'Adds a status to a team workflow (`team_id`) or to the organization-wide workflow. `category` decides how the status behaves: tasks in `DONE` count as completed and in `CANCELLED` as cancelled, and `IN_PROGRESS` / `IN_REVIEW` mark started work in reports.',
            '',
            'A unique `slug` is derived from the name; use slugs in `allowed_transitions`. The status goes at the end unless `sort_order` is given, and `is_default: true` makes it the status of new tasks in place of the current default. Records `task_status.created` and publishes `tasks.workflow.changed`.',
        ].join('\n'),
    })
    createStatus(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTaskStatusDto) {
        return this.config.createStatus(ctx, dto);
    }

    @Post('task-statuses/reorder')
    @RequirePermission('tasks.workflows.manage')
    @ApiOperation({
        summary: 'Reorder workflow statuses',
        description: 'Sets the board order of statuses: send the ids of one workflow in the new order. `400` `reorder_invalid` when an id is unknown or the statuses belong to different workflows. Records `task_status.reordered`.',
    })
    reorder(@CurrentOrg() ctx: OrgContext, @Body() dto: ReorderStatusesDto) {
        return this.config.reorderStatuses(ctx, dto);
    }

    @Patch('task-statuses/:id')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the task status (UUID).' })
    @ApiOperation({
        summary: 'Update a workflow status',
        description: "Changes a status's name, category, color, order, default flag or `allowed_transitions` (the slugs a task in this status may move to; empty allows any). Making it the default unsets the previous default of the same workflow. Records `task_status.updated` and publishes `tasks.workflow.changed`. `404` `task_status_not_found`.",
    })
    updateStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTaskStatusDto) {
        return this.config.updateStatus(ctx, id, dto);
    }

    @Post('task-statuses/:id/archive')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the task status (UUID).' })
    @ApiOperation({
        summary: 'Archive or restore a workflow status',
        description: [
            'Archives an active status, or restores an archived one (the body is then ignored). Archived statuses are hidden from boards and pickers.',
            '',
            'If tasks use the status, send `replacement_status_id` (another active status of the same workflow): the tasks move there first, and the replacement becomes the default when the archived status was the default. A workflow keeps at least one status.',
            '',
            '**Errors.** `409` `task_status_in_use` (with `count`) without a replacement, `400` `task_status_replacement_invalid`, `409` `task_status_last`. Records `task_status.archived` or `task_status.restored`.',
        ].join('\n'),
    })
    archiveStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveTaskStatusDto) {
        return this.config.archiveStatus(ctx, id, dto);
    }

    @Get('task-types')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List task types',
        description: 'Returns the task types of the organization (such as Feature or Bug) in display order, each with its icon, color, default flag, template and the number of tasks using it. Archived types are included with `include_archived=true`. Default types are created on first use.',
    })
    types(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ArchivedSchema)) q: Archived) {
        return this.config.listTypes(ctx, !!q.include_archived);
    }

    @Post('task-types')
    @RequirePermission('tasks.workflows.manage')
    @ApiOperation({
        summary: 'Create a task type',
        description: 'Creates a task type with a unique slug derived from its name, at the end of the list. `is_default: true` makes it the type new tasks get when `type_id` is omitted, replacing the previous default. Records `task_type.created`.',
    })
    createType(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTaskTypeDto) {
        return this.config.createType(ctx, dto);
    }

    @Patch('task-types/:id')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the task type (UUID).' })
    @ApiOperation({
        summary: 'Update a task type',
        description: 'Changes the name, icon, color or default flag of a task type. Making it the default unsets the previous default. Records `task_type.updated`. `404` `task_type_not_found`.',
    })
    updateType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTaskTypeDto) {
        return this.config.updateType(ctx, id, dto);
    }

    @Post('task-types/:id/archive')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the task type (UUID).' })
    @ApiOperation({
        summary: 'Archive or restore a task type',
        description: 'Toggles the archive state of a task type: an active type is archived (and stops being the default), an archived one is restored. Archived types cannot be set on tasks, but tasks that have one keep it. Records `task_type.archived` or `task_type.restored`.',
    })
    archiveType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveType(ctx, id);
    }

    @Get('task-labels')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List labels',
        description: 'Returns the task labels of the organization in name order, each with its color, parent group (`parent`) and how many tasks use it. Archived labels are included with `include_archived=true`.',
    })
    labels(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ArchivedSchema)) q: Archived) {
        return this.config.listLabels(ctx, !!q.include_archived);
    }

    @Post('task-labels')
    @RequirePermission('tasks.workflows.manage')
    @ApiOperation({
        summary: 'Create a label',
        description: 'Creates a task label with a unique slug derived from its name. Set `parent_label_id` to place it in a label group. Records `task_label.created`. `404` `task_label_not_found` for an unknown parent.',
    })
    createLabel(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTaskLabelDto) {
        return this.config.createLabel(ctx, dto);
    }

    @Patch('task-labels/:id')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the label (UUID).' })
    @ApiOperation({
        summary: 'Update a label',
        description: 'Changes the name, color or group of a label. A label cannot be its own group (`400` `label_cycle`). Records `task_label.updated`. `404` `task_label_not_found`.',
    })
    updateLabel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTaskLabelDto) {
        return this.config.updateLabel(ctx, id, dto);
    }

    @Post('task-labels/:id/archive')
    @RequirePermission('tasks.workflows.manage')
    @ApiParam({ name: 'id', description: 'ID of the label (UUID).' })
    @ApiOperation({
        summary: 'Archive or restore a label',
        description: 'Toggles the archive state of a label: an active label is archived, an archived one restored. Tasks keep archived labels. Records `task_label.archived` or `task_label.restored`.',
    })
    archiveLabel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveLabel(ctx, id);
    }
}

/** 06 §4 — cycles (sprints). */
@ApiTags('Tasks · Cycles')
@ApiBearerAuth()
@Controller('cycles')
@UseGuards(JwtGuard, PermissionsGuard)
export class CyclesController {
    constructor(private readonly cycles: CyclesService) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List cycles',
        description: 'Returns a paginated list of cycles (sprints), newest start date first, with their team and project. Each cycle has `progress`: task counts (`total`, `done`, `in_progress`, `cancelled`), estimate points (`points_total`, `points_done`) and `percent` done, counting only tasks you can see; cancelled tasks are excluded from the total. Filter by `team_id`, `project_id` and `status`; `search` matches the name.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CycleQuerySchema)) q: CycleQuery) {
        return this.cycles.list(ctx, q);
    }

    @Get(':id')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Get a cycle',
        description: 'Returns a cycle with its progress, its non-archived tasks you can see (in board order) and a daily `burndown` from start to end date: `remaining` open tasks at the end of each day (`null` for future days) next to an `ideal` straight line. Cancelled tasks are left out of the burndown. `404` `cycle_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.cycles.get(ctx, id);
    }

    @Post()
    @RequirePermission('tasks.cycles.manage')
    @ApiOperation({
        summary: 'Create a cycle',
        description: 'Creates a cycle for a team (or without one) and optionally a project. Cycles are numbered per team, and the name defaults to `Cycle <number>`. The status is `ACTIVE` when today falls within the dates, otherwise `PLANNED`. Records `cycle.created` and publishes `tasks.cycle.created`. `400` `cycle_dates_invalid` when it ends before it starts, `400` `team_not_found` or `project_not_found`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCycleDto) {
        return this.cycles.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('tasks.cycles.manage')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Update a cycle',
        description: 'Changes the name, goal or dates of a cycle, or its `status`: set `ACTIVE` to start it, `PLANNED` or `CANCELLED` otherwise (complete it with the complete endpoint). A team can have only one active cycle (`409` `cycle_already_active`), and completed cycles cannot change (`409` `cycle_completed`). Starting a cycle records `cycle.started` and publishes `tasks.cycle.started`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCycleDto) {
        return this.cycles.update(ctx, id, dto);
    }

    @Post(':id/complete')
    @RequirePermission('tasks.cycles.manage')
    @ApiParam({ name: 'id', description: 'ID of the cycle (UUID).' })
    @ApiOperation({
        summary: 'Complete a cycle',
        description: [
            "Marks the cycle `COMPLETED` and moves its unfinished tasks (any open status category) either to the team's next planned or active cycle (`carry_over: \"next\"`) or back to the backlog without a cycle (`\"backlog\"`). When the next cycle starts within a day and is still planned, it becomes active.",
            '',
            'Returns the cycle with `carried_over` (number of tasks moved) and `next_cycle`. **Errors.** `409` `cycle_no_next` when there is no next cycle, `409` `cycle_completed` when already completed. Records `cycle.completed` and publishes `tasks.cycle.completed`.',
        ].join('\n'),
    })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteCycleDto) {
        return this.cycles.complete(ctx, id, dto);
    }
}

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
