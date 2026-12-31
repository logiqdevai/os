import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { TasksService } from '../services/tasks.service';
import { TaskDetailsService } from '../services/task-details.service';
import { TaskRecurrenceService } from '../services/task-recurrence.service';
import { TaskRecurrenceRuleSchema, type TaskRecurrenceRuleInput } from '../utils/task-recurrence.utils';
import {
    AssignTaskDto,
    BulkTaskDto,
    CreateChecklistItemDto,
    CreateCommentDto,
    CreateDependencyDto,
    CreateTaskDto,
    MoveTaskDto,
    UpdateChecklistItemDto,
    UpdateCommentDto,
    UpdateTaskDto,
    WatcherDto,
} from '../dto/create-task.dto';
import { BoardQuery, BoardQuerySchema, TaskLookupQuery, TaskLookupSchema, TaskQuery, TaskQuerySchema, TaskWorkloadQuery, TaskWorkloadSchema } from '../dto/task-query.schema';

/**
 * 06 Tasks. `:id` accepts the task uuid or its identifier (e.g. WEB-142). Static paths are declared before `:id`.
 */
@ApiTags('Tasks · Tasks')
@ApiBearerAuth()
@Controller('tasks')
@UseGuards(JwtGuard, PermissionsGuard)
export class TasksController {
    constructor(
        private readonly tasks: TasksService,
        private readonly details: TaskDetailsService,
        private readonly recurrence: TaskRecurrenceService,
    ) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List tasks',
        description: [
            'Returns a paginated list of tasks you can see. Archived tasks are excluded unless `archived=true`, and task templates are never listed.',
            '',
            '**Filters.** Combine any of `mine`, `assignee` and `reporter` (a membership id, `me` or `none`), `status_id`, `status_category`, `label_id` and `priority` (comma-separated lists), `type_id`, `team_id`, `project_id`, `milestone_id`, `cycle_id`, `release_id`, `parent_task_id` (`none` for top-level tasks), `due`, `blocked`, `customer_visible` and `open`. `linked_entity_type` and `linked_entity_id` return tasks linked to a CRM record and must be sent together (`400` `task_link_filter_incomplete`).',
            '',
            '**Search and sorting.** `search` matches the title and description and, for a number or an identifier like `WEB-142`, the task number. `order_by` accepts `created_at`, `updated_at` (default), `number`, `title`, `completed_at`, `priority`, `due_date` (empty dates last) or `rank` (board order).',
            '',
            '**Visibility.** With organization-wide scope you see every task. Otherwise you see tasks of your teams, projects, branches and customers, tasks you created, are assigned to or watch, and tasks of projects you belong to. Each row includes `has_recurrence`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskQuerySchema)) query: TaskQuery) {
        return this.tasks.findAll(ctx, query);
    }

    @Get('lookup')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'Search tasks for a picker',
        description: 'Lightweight task search for linking tasks from other records. Returns up to `limit` tasks (default 20, max 50) you can see, most recently updated first, each with `id`, `identifier`, `title`, its status name and category, and the project. Filter with `search` (title, description or number), `project_id` and `open=true` to hide done and cancelled tasks.',
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskLookupSchema)) query: TaskLookupQuery) {
        return this.tasks.lookup(ctx, query);
    }

    @Get('people')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'List assignable people',
        description: 'Returns up to 50 active members of the organization for assignee and watcher pickers, with their membership id, name and photo. `search` matches the display name, first or last name and email. Use the returned membership ids in `assignee_ids`.',
    })
    people(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskLookupSchema)) query: TaskLookupQuery) {
        return this.tasks.people(ctx, query.search);
    }

    @Get('board')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({
        summary: 'Get a task board',
        description: [
            "Returns a team's Kanban board: the `team`, the `statuses` of its workflow (the columns, in order) and the `tasks`, ordered by board rank. Omit `team_id` (or send `none`) for tasks without a team and the organization-wide workflow; default statuses are created on first use.",
            '',
            'Accepts the same filters as the task list. Returns up to `limit` tasks (default 500, max 1000) without pagination, all within your task visibility. `404` `team_not_found` for an unknown team.',
        ].join('\n'),
    })
    board(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BoardQuerySchema)) query: BoardQuery) {
        return this.tasks.board(ctx, query);
    }

    @Get('workload')
    @RequirePermission('tasks.workload.read')
    @ApiOperation({
        summary: 'Get team workload',
        description: [
            'Shows how open work is spread across people, for capacity planning. For each assignee it returns counts of `open`, `in_progress` (in progress or in review), `overdue`, `blocked` and `urgent` (high or urgent priority) tasks, `due_this_week`, and the sum of estimate `points`, sorted by open tasks.',
            '',
            '`flags` highlights people with 3 or more overdue tasks (`overdue`), 2 or more blocked (`blocked`) or 15 or more open (`overloaded`). A task with several assignees counts for each of them; tasks without one are summed in `unassigned`. Filter by `team_id`, `cycle_id` or `project_id`. Only tasks you can see are counted.',
        ].join('\n'),
    })
    workload(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskWorkloadSchema)) query: TaskWorkloadQuery) {
        return this.tasks.workload(ctx, query);
    }

    @Post()
    @RequirePermission('tasks.tasks.create')
    @ApiOperation({
        summary: 'Create a task',
        description: [
            "Creates a task and returns it in full. The task gets the next number of its team, giving an identifier such as `WEB-142` (`TASK-<n>` without a team key). The team defaults to the parent task's team, then the project's team.",
            '',
            "**Defaults.** The status is the workflow's default status unless `status_id` is given. `type_id` defaults to the organization's default task type (send `null` for no type); the type's template can prefill priority, estimate points and checklist items. You become the reporter and a watcher, and assignees are added as watchers.",
            '',
            "**Rules.** Assigning anyone other than yourself needs `tasks.tasks.assign` (`403` `permission_denied`). Without organization-wide scope you can only create tasks in teams and projects you reach (`403` `out_of_scope`). CRM `links` need read access to each record. Unknown references answer `400` `reference_not_found`; a status of another team's workflow `400` `task_status_other_workflow`.",
            '',
            'Records `task.created` in the audit log and publishes the `tasks.task.created` event (plus `tasks.task.assigned` for other assignees), which notifies assignees and mentioned members and reaches webhooks. Automatic project progress is recalculated.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTaskDto) {
        return this.tasks.create(ctx, dto);
    }

    @Post('bulk')
    @RequirePermission('tasks.bulk.execute')
    @ApiOperation({
        summary: 'Bulk update tasks',
        description: [
            'Applies one change to up to 200 tasks. Send a `patch` (status, priority, assignees, cycle, project or due date), an `action`, or both:',
            '',
            '- `archive` / `restore`: archive or unarchive',
            '- `delete`: move to the Tasks trash',
            '- `add_labels` / `remove_labels`: add or remove `label_ids`',
            '',
            "Each task goes through the same checks and side effects as a single update, so tasks you cannot change fail on their own without stopping the rest. The response has the number `updated` and a `failed` list with each task's `id` and error. A summary `task.bulk_updated` audit event is recorded. `400` `bulk_nothing_to_do` without a patch or action.",
        ].join('\n'),
    })
    bulk(@CurrentOrg() ctx: OrgContext, @Body() dto: BulkTaskDto) {
        return this.tasks.bulk(ctx, dto);
    }

    @Get(':id')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Get a task',
        description: [
            'Returns one task with everything needed for its detail view: status, type, labels, assignees, reporter, project, workstream, release, parent and sub-tasks, checklist, dependencies in both directions (`dependencies_from`, `dependencies_to`), watchers, attachments and CRM links (with a `label` when you can read the record).',
            '',
            '`workflow_statuses` lists the statuses the task may move to from its current one, `is_watching` tells whether you watch it, and `has_recurrence` whether it repeats. A parent task in the trash is returned as `null`. `404` `task_not_found` when the task does not exist or is outside your visibility.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.findOne(ctx, id);
    }

    @Patch(':id')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Update a task',
        description: [
            'Updates the fields you send and returns the full task. `label_ids` and `assignee_ids` replace the whole list.',
            '',
            "**Status.** A new `status_id` must belong to the task's team workflow (`400` `task_status_other_workflow`) and be an allowed transition from the current status (`409` `task_status_transition_not_allowed`). Moving to a done status sets `completed_at` and clears `blocked`; moving to cancelled sets `cancelled_at`; reopening clears both. Status changes are kept in the status history.",
            '',
            "**Team.** Moving a task to another team gives it that team's next number (for example `WEB-12` becomes `APP-4`) and maps the status to the same category in the new workflow.",
            '',
            'Changing assignees other than yourself needs `tasks.tasks.assign`. Setting a parent that would create a loop answers `400` `task_parent_cycle`. Records `task.updated` (and `task.status_changed`, `task.assigned` when relevant) and publishes `tasks.task.updated`, `tasks.task.status_changed` or `tasks.task.completed`, which notify watchers.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
        return this.tasks.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('tasks.tasks.delete')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Delete a task',
        description: 'Moves the task to the Tasks trash. It can be restored, or deleted permanently, through the trash endpoints until the trash period ends; then it is purged with its comments, checklist, attachment links and dependencies. Sub-tasks stay and keep their parent until the purge. A repeat rule creates no copies while the task is in the trash and is deleted with it.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.remove(ctx, id);
    }

    @Post(':id/archive')
    @RequirePermission('tasks.tasks.archive')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Archive a task',
        description: 'Archives the task: it leaves lists, boards and reports but keeps all its data and can be restored at any time. Returns `{ id, archived: true }`, records `task.archived` and publishes `tasks.task.archived`. Archived tasks no longer count towards automatic project progress.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('tasks.tasks.archive')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Restore an archived task',
        description: 'Brings an archived task back into lists and boards. Returns `{ id, archived: false }`, records `task.restored` and publishes `tasks.task.restored`. For tasks in the trash, use the trash restore endpoint instead.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.archive(ctx, id, true);
    }

    // --- Repeat (06 §3 recurring tasks; schedule hosted by 20 Automation Engine) ---

    @Get(':id/recurrence')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Get the repeat rule of a task',
        description: [
            'Returns the repeat rule of the task, or of its original when the task is a copy made by a rule. The response includes `task_id` (the original), `template` (the original when this is a copy), the `rule`, a readable `summary`, `status` and `active`, the number of copies `generated` and existing `copies`, the next five due days in `next_occurrences`, and the last run (`last_run_at`, `last_run_status`, `last_error`).',
            '',
            '`rule` is `null` when the task does not repeat, or when it is a copy whose original you cannot see.',
        ].join('\n'),
    })
    getRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.recurrence.get(ctx, id);
    }

    @Put(':id/recurrence')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Set the repeat rule of a task',
        description: [
            "Makes the task repeat, or replaces its rule. On each due day, at `time` in the rule's timezone, a copy of the original is created with the same title, description, team, project, type, priority, labels, assignees, estimates and checklist; its due date is the occurrence day and the start date keeps the original's offset. Copies are linked to the original. When sent for a copy, the rule of its original changes.",
            '',
            'Repeating creates tasks, so you also need `tasks.tasks.create` (`403` `permission_denied`). Returns the same shape as the get endpoint.',
            '',
            '**Errors.** `400` `task_recurrence_invalid` (with `errors` per field) or for an unknown timezone, `400` `task_archived`, `400` `task_recurrence_count_reached` when `count` is not above the copies already made, `400` `task_recurrence_no_future` when the dates leave no future day. Records `task.recurrence_set` and publishes `tasks.task.recurrence_set`.',
        ].join('\n'),
    })
    @ApiBody({ description: 'The repeat rule. Defaults: `interval` 1, `time` 08:00, `timezone` the organization timezone.', schema: z.toJSONSchema(TaskRecurrenceRuleSchema, { io: 'input', target: 'openapi-3.0' }) as Record<string, any> })
    setRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() body: TaskRecurrenceRuleInput) {
        return this.recurrence.set(ctx, id, body);
    }

    @Delete(':id/recurrence')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Stop repeating a task',
        description: 'Deletes the repeat rule of the task (or of its original when sent for a copy). Copies already created stay. Returns the repeat state with `rule: null`. Records `task.recurrence_stopped` and publishes `tasks.task.recurrence_stopped`. `404` `task_recurrence_not_found` when the task does not repeat.',
    })
    stopRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.recurrence.stop(ctx, id);
    }

    @Post(':id/assign')
    @RequirePermission('tasks.tasks.assign')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Assign a task',
        description: 'Replaces the assignees of the task with `assignee_ids` (membership ids); an empty list unassigns everyone. New assignees become watchers and are notified through the `tasks.task.assigned` event. Behaves like updating `assignee_ids` and returns the full task. `400` `reference_not_found` for an unknown member.',
    })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: AssignTaskDto) {
        return this.tasks.assign(ctx, id, dto);
    }

    @Post(':id/move')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Move a task on the board',
        description: 'Changes the position of a task on the board, and optionally its column. The new rank places it between `after_task_id` and `before_task_id` (either may be omitted at the ends of a column). With a different `status_id` the move is a status change with the same workflow rules and side effects as an update, and the full task is returned; otherwise the response is `{ id, rank }`.',
    })
    move(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: MoveTaskDto) {
        return this.tasks.move(ctx, id, dto);
    }

    @Get(':id/activity')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Get task activity',
        description: 'Returns the history of a task, newest first: `status_history` (each status change with from / to status, who made it and how long the task stayed in the previous status, in `seconds_in_previous`) and `events` from the audit log (event type, actor or service account, channel such as UI, API or MCP, and the `before` / `changes` values). Up to 100 entries of each.',
    })
    activity(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.activity(ctx, id);
    }

    // --- Comments ---

    @Get(':id/comments')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'List comments',
        description: 'Returns the comments of a task, oldest first, with their author. Comments are `INTERNAL` or `CUSTOMER_VISIBLE`. Internal comments are only returned when you hold `tasks.comments.internal.read`; without it you see customer-visible comments and your own. Deleted comments are left out.',
    })
    comments(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.details.listComments(ctx, id);
    }

    @Post(':id/comments')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Add a comment',
        description: [
            'Adds a comment to the task, optionally as a reply (`parent_comment_id`). `visibility` defaults to `INTERNAL`, which needs `tasks.comments.internal.read`; `CUSTOMER_VISIBLE` comments are only allowed on customer-visible tasks (`400` `task_not_customer_visible`) and appear in the customer portal.',
            '',
            'You become a watcher of the task. Watchers and the members in `mentions` are notified through the `tasks.task.commented` event, and `task.commented` is audited. `400` `comment_not_found` for an unknown reply target, `400` `reference_not_found` for an unknown mentioned member.',
        ].join('\n'),
    })
    comment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateCommentDto) {
        return this.details.createComment(ctx, id, dto);
    }

    @Patch(':id/comments/:commentId')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'commentId', description: 'ID of the comment (UUID).' })
    @ApiOperation({
        summary: 'Edit a comment',
        description: "Replaces the body of one of your own comments and sets `edited_at`. The previous text is kept in the audit event `task.comment_edited`. `403` `not_comment_author` for someone else's comment, `404` `comment_not_found`.",
    })
    editComment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: UpdateCommentDto) {
        return this.details.updateComment(ctx, id, commentId, dto);
    }

    @Delete(':id/comments/:commentId')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'commentId', description: 'ID of the comment (UUID).' })
    @ApiOperation({
        summary: 'Delete a comment',
        description: "Deletes a comment. You can delete your own comments; deleting other people's needs `tasks.tasks.delete` (`403` `not_comment_author`). Records `task.comment_deleted`. `404` `comment_not_found`.",
    })
    deleteComment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.details.deleteComment(ctx, id, commentId);
    }

    // --- Checklist ---

    @Post(':id/checklist')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Add a checklist item',
        description: "Adds an item at the end of the task's checklist and returns it. Records `task.checklist_item_added`.",
    })
    addChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateChecklistItemDto) {
        return this.details.addChecklistItem(ctx, id, dto);
    }

    @Patch(':id/checklist/:itemId')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'itemId', description: 'ID of the checklist item (UUID).' })
    @ApiOperation({
        summary: 'Update a checklist item',
        description: 'Renames, ticks or reorders a checklist item. Setting `is_completed: true` records when and by whom it was completed; `false` clears that. Returns the item and records `task.checklist_item_updated`. `404` `checklist_item_not_found`.',
    })
    updateChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: UpdateChecklistItemDto) {
        return this.details.updateChecklistItem(ctx, id, itemId, dto);
    }

    @Delete(':id/checklist/:itemId')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'itemId', description: 'ID of the checklist item (UUID).' })
    @ApiOperation({
        summary: 'Delete a checklist item',
        description: "Removes an item from the task's checklist permanently and records `task.checklist_item_removed`. `404` `checklist_item_not_found`.",
    })
    deleteChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
        return this.details.deleteChecklistItem(ctx, id, itemId);
    }

    // --- Dependencies ---

    @Post(':id/dependencies')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Link two tasks',
        description: [
            'Creates a dependency from this task to `target_task_id`. `type` is `BLOCKS` (default: this task blocks the target), `RELATED` or `DUPLICATE_OF` (also marks this task as a duplicate of the target). You need edit access to this task and read access to the target.',
            '',
            '**Errors.** `400` `dependency_self`, `409` `dependency_cycle` when the target already blocks this task, `409` `dependency_exists` for a link that exists. Records `task.dependency_added` and publishes `tasks.dependency.added`.',
        ].join('\n'),
    })
    addDependency(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateDependencyDto) {
        return this.details.addDependency(ctx, id, dto);
    }

    @Delete(':id/dependencies/:dependencyId')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'dependencyId', description: 'ID of the dependency (UUID), from `dependencies_from` or `dependencies_to`.' })
    @ApiOperation({
        summary: 'Remove a task link',
        description: 'Deletes a dependency where this task is the source or the target. Removing a `DUPLICATE_OF` link also clears the duplicate mark. Records `task.dependency_removed`. `404` `dependency_not_found`.',
    })
    removeDependency(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('dependencyId', ParseUUIDPipe) dependencyId: string) {
        return this.details.removeDependency(ctx, id, dependencyId);
    }

    // --- Watchers ---

    @Post(':id/watchers')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Watch a task',
        description: 'Adds a watcher, who is notified of updates, status changes and comments. Without `membership_id` you watch the task yourself; adding someone else needs `tasks.tasks.update` on the task. Adding an existing watcher changes nothing. Returns `{ watching: true }` and records `task.watcher_added`.',
    })
    watch(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: WatcherDto) {
        return this.details.watch(ctx, id, dto.membership_id);
    }

    @Delete(':id/watchers')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Stop watching a task',
        description: "Removes you from the task's watchers so you stop getting its notifications. Returns `{ watching: false }`.",
    })
    unwatch(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.details.unwatch(ctx, id);
    }

    @Delete(':id/watchers/:membershipId')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the watcher to remove (UUID).' })
    @ApiOperation({
        summary: 'Remove a watcher',
        description: "Removes another member from the task's watchers. Returns `{ watching: false }` and records `task.watcher_removed`.",
    })
    removeWatcher(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.details.unwatch(ctx, id, membershipId);
    }

    // --- Attachments ---

    @Post(':id/attachments')
    @RequirePermission('tasks.tasks.update')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ description: 'Multipart form with one file in the `file` field.', schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'The file to attach.' } } } })
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiOperation({
        summary: 'Upload an attachment',
        description: 'Uploads a file to the task as `multipart/form-data` with the file in the `file` field. The file is stored as a document linked to the task (and its project), so it also appears in Documents; you do not need document permissions. Returns the attachment with its document metadata. Records `task.attachment_added` and publishes `tasks.attachment.added`.',
    })
    addAttachment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @UploadedFile() file: IncomingFile) {
        // Multer decodes header values as latin1; restore UTF-8 file names.
        if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return this.details.addAttachment(ctx, id, file);
    }

    @Get(':id/attachments/:attachmentId/url')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'attachmentId', description: 'ID of the task attachment (UUID).' })
    @ApiQuery({ name: 'disposition', required: false, description: '`inline` to display the file in the browser; anything else (default) downloads it.', schema: { type: 'string', enum: ['inline', 'attachment'] } })
    @ApiOperation({
        summary: 'Get an attachment download URL',
        description: 'Returns a short-lived signed `url` for an attachment and its `expires_at`. Use `disposition=inline` to show the file in the browser (previews); any other value, or none, makes it download. `404` `attachment_not_found`.',
    })
    attachmentUrl(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string, @Query('disposition') disposition?: string) {
        return this.details.attachmentUrl(ctx, id, attachmentId, disposition === 'inline' ? 'inline' : 'attachment');
    }

    @Delete(':id/attachments/:attachmentId')
    @RequirePermission('tasks.tasks.update')
    @ApiParam({ name: 'id', description: 'ID of the task (UUID) or its identifier, such as `WEB-142`.' })
    @ApiParam({ name: 'attachmentId', description: 'ID of the task attachment (UUID).' })
    @ApiOperation({
        summary: 'Remove an attachment',
        description: 'Removes the attachment from the task and records `task.attachment_removed`. The underlying document is not deleted from Documents. `404` `attachment_not_found`.',
    })
    removeAttachment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string) {
        return this.details.removeAttachment(ctx, id, attachmentId);
    }
}
