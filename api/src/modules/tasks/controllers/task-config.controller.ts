import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { TaskConfigService } from '../services/task-config.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { StatusQuery, StatusQuerySchema } from '../dto/task-query.schema';
import { ArchiveTaskStatusDto, CreateTaskLabelDto, CreateTaskStatusDto, CreateTaskTypeDto, ReorderStatusesDto, UpdateTaskLabelDto, UpdateTaskStatusDto, UpdateTaskTypeDto } from '../dto/task-config.dto';
import { Archived, ArchivedSchema } from '../dto/task-planning.dto';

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
