import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { TasksService } from './services/tasks.service';
import { TaskDetailsService } from './services/task-details.service';
import { TaskRecurrenceService } from './services/task-recurrence.service';
import { TaskRecurrenceRuleSchema } from './utils/task-recurrence.utils';
import { CyclesService } from './services/cycles.service';
import { TaskConfigService } from './services/task-config.service';
import { TaskReportsService } from './services/task-reports.service';
import { TaskReportQuerySchema } from './dto/task-reports.schema';
import { ReleaseNotesService } from './services/release-notes.service';
import { ReleasesService } from './services/releases.service';
import {
    AssignTaskSchema, BulkTaskSchema, CommentTaskSchema, CreateChecklistItemSchema, CreateDependencySchema, CreateTaskSchema, MoveTaskSchema, UpdateChecklistItemSchema,
    UpdateCommentSchema, UpdateTaskSchema, WatcherSchema,
} from './dto/create-task.dto';
import { BoardQuerySchema, CycleQuerySchema, ReleaseQuerySchema, StatusQuerySchema, TaskLookupSchema, TaskQuerySchema, TaskWorkloadSchema } from './dto/task-query.schema';
import { PublishReleaseNotesToolSchema, ReleaseIdToolSchema } from './dto/release-notes.dto';
import {
    ArchiveTaskStatusSchema, CompleteCycleSchema, CreateCycleSchema, CreateDeploymentSchema, CreateReleaseSchema, CreateTaskLabelSchema, CreateTaskStatusSchema, CreateTaskTypeSchema,
    ReleaseTasksSchema, ReorderStatusesSchema, UpdateCycleSchema, UpdateReleaseSchema, UpdateTaskLabelSchema, UpdateTaskStatusSchema, UpdateTaskTypeSchema,
} from './dto/task-config.dto';
import { ArchivedSchema } from './dto/task-planning.dto';

const key = z.object({ id: z.string().min(1).describe('Task uuid or identifier such as WEB-142') });
const uuidKey = z.object({ id: z.string().uuid() });

/** MCP tools for 06 Tasks — same service methods and validation as REST. */
@Injectable()
export class TasksMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly tasks: TasksService,
        private readonly details: TaskDetailsService,
        private readonly cycles: CyclesService,
        private readonly config: TaskConfigService,
        private readonly reports: TaskReportsService,
        private readonly releaseNotes: ReleaseNotesService,
        private readonly recurrence: TaskRecurrenceService,
        private readonly releases: ReleasesService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.TASKS, resource_type: 'task' };
        this.registry.registerMany([
            { ...base, name: 'tasks_tasks_list', description: 'List tasks. Filters: mine, assignee (uuid|me|none), status_category (BACKLOG,TODO,IN_PROGRESS,IN_REVIEW,DONE), project_id, team_id, cycle_id, label_id, priority, due (overdue|today|week), open, type_id, archived (true = archived tasks only), linked_entity_type + linked_entity_id (tasks linked to a CRM_COMPANY, CRM_CONTACT, CRM_DEAL or CRM_LEAD), search.', permission: 'tasks.tasks.read', input: TaskQuerySchema, handler: (ctx, a) => this.tasks.findAll(ctx, a) },
            { ...base, name: 'tasks_tasks_lookup', description: 'Find tasks by identifier or title (small picker result).', permission: 'tasks.tasks.read', input: TaskLookupSchema, handler: (ctx, a) => this.tasks.lookup(ctx, a) },
            { ...base, name: 'tasks_tasks_get', description: 'Get one task by uuid or identifier (WEB-142) with sub-tasks, checklist, links and allowed statuses.', permission: 'tasks.tasks.read', input: key, handler: (ctx, a) => this.tasks.findOne(ctx, a.id) },
            { ...base, name: 'tasks_tasks_create', description: 'Create a task. team_id gives the identifier prefix and workflow; status defaults to the workflow default. links attaches it to CRM records (a follow-up for a company, contact, deal or lead).', permission: 'tasks.tasks.create', input: CreateTaskSchema, handler: (ctx, a) => this.tasks.create(ctx, a) },
            {
                ...base, name: 'tasks_tasks_update', description: 'Update a task: title, description, status_id (must be allowed by the workflow), priority, due_date, estimate, project, cycle, labels.', permission: 'tasks.tasks.update', input: UpdateTaskSchema,
                handler: (ctx, { id, ...dto }) => this.tasks.update(ctx, id, dto),
            },
            { ...base, name: 'tasks_tasks_assign', description: 'Set the assignees of a task (list of member ids; empty list unassigns).', permission: 'tasks.tasks.assign', input: AssignTaskSchema, handler: (ctx, a) => this.tasks.assign(ctx, a.id, { assignee_ids: a.assignee_ids }) },
            {
                ...base, name: 'tasks_comments_create', description: 'Comment on a task (visibility INTERNAL or CUSTOMER_VISIBLE; mentions are membership ids).', permission: 'tasks.tasks.update', any_permissions: ['tasks.tasks.create'], input: CommentTaskSchema,
                handler: (ctx, { id, ...dto }) => this.details.createComment(ctx, id, dto),
            },
            { ...base, name: 'tasks_tasks_archive', description: 'Archive a task (hidden from lists and boards; list archived ones with tasks_tasks_list archived=true).', permission: 'tasks.tasks.archive', input: key, handler: (ctx, a) => this.tasks.archive(ctx, a.id) },
            { ...base, name: 'tasks_tasks_restore', description: 'Restore an archived task to lists and boards.', permission: 'tasks.tasks.archive', input: key, handler: (ctx, a) => this.tasks.archive(ctx, a.id, true) },
            { ...base, name: 'tasks_recurrence_get', description: 'Repeat rule of a task (or of its original when the task is a copy), next due days and the last run.', permission: 'tasks.tasks.read', input: key, handler: (ctx, a) => this.recurrence.get(ctx, a.id) },
            {
                ...base, name: 'tasks_recurrence_set',
                description: 'Make a task repeat: a copy is created on each due day (due that day). rule: frequency DAILY|WEEKLY|MONTHLY, interval (every N), weekdays (0=Sun…6=Sat, WEEKLY), month_day (MONTHLY), starts_on, optional ends_on or count, time HH:MM, timezone. Needs tasks.tasks.create too.',
                permission: 'tasks.tasks.update', input: z.object({ id: key.shape.id, rule: TaskRecurrenceRuleSchema }),
                handler: (ctx, a) => this.recurrence.set(ctx, a.id, a.rule),
            },
            { ...base, name: 'tasks_recurrence_stop', description: 'Stop repeating a task (copies already created stay).', permission: 'tasks.tasks.update', input: key, handler: (ctx, a) => this.recurrence.stop(ctx, a.id) },
            { ...base, resource_type: 'task_type', name: 'tasks_types_list', description: 'Task types (Task, Bug, Feature…); use the ids for type_id.', permission: 'tasks.tasks.read', input: z.object({}), handler: (ctx) => this.config.listTypes(ctx) },
            { ...base, name: 'tasks_tasks_delete', description: 'Move a task to the Tasks trash (restorable with tasks_trash_restore until the trash period ends; sub-tasks stay).', permission: 'tasks.tasks.delete', sensitive: true, input: key, handler: (ctx, a) => this.tasks.remove(ctx, a.id) },
            { ...base, name: 'tasks_bulk_execute', description: 'Bulk change status/priority/assignee/cycle/project/due date, add or remove labels, archive, restore or delete (move to the trash) up to 200 tasks.', permission: 'tasks.bulk.execute', sensitive: true, input: BulkTaskSchema, handler: (ctx, a) => this.tasks.bulk(ctx, a) },
            { ...base, name: 'tasks_workload_read', description: 'Open tasks per person: in progress, overdue, blocked, points, due this week.', permission: 'tasks.workload.read', input: TaskWorkloadSchema, handler: (ctx, a) => this.tasks.workload(ctx, a) },
            { ...base, name: 'tasks_reports_read', description: 'Task flow report for a team/project and date range: throughput per week, created vs completed, median lead and cycle time, open/overdue/blocked, by assignee/label/priority, and a cycle burn-up (cycle_id).', permission: 'tasks.tasks.read', input: TaskReportQuerySchema, handler: (ctx, a) => this.reports.report(ctx, a) },
            { ...base, resource_type: 'release', name: 'tasks_releases_notes_draft', description: 'Draft release notes from the tasks of a release with the organization AI key (returned, not saved). Without AI, returns a task-list draft and a message.', permission: 'tasks.releases.manage', input: ReleaseIdToolSchema, handler: (ctx, a) => this.releaseNotes.draft(ctx, a.id) },
            {
                ...base, resource_type: 'release', name: 'tasks_releases_notes_publish', description: 'Save and publish release notes (Markdown) on a release; customer-visible releases announce them to customers.', permission: 'tasks.releases.manage', sensitive: true, input: PublishReleaseNotesToolSchema,
                handler: (ctx, { id, ...dto }) => this.releaseNotes.publish(ctx, id, dto),
            },
            { ...base, resource_type: 'cycle', name: 'tasks_cycles_list', description: 'List cycles (sprints) with progress.', permission: 'tasks.tasks.read', input: CycleQuerySchema, handler: (ctx, a) => this.cycles.list(ctx, a) },
            { ...base, resource_type: 'task_status', name: 'tasks_workflows_read', description: 'Statuses of every team workflow (use the ids for status_id).', permission: 'tasks.tasks.read', input: z.object({}), handler: (ctx) => this.config.workflows(ctx) },

            // Board, people, activity.
            { ...base, name: 'tasks_tasks_board', description: 'Kanban board of a team: workflow statuses (columns) and tasks in board order (omit team_id or send none for tasks without a team). Same filters as tasks_tasks_list; limit default 500, max 1000.', permission: 'tasks.tasks.read', input: BoardQuerySchema, handler: (ctx, a) => this.tasks.board(ctx, a) },
            {
                ...base, name: 'tasks_tasks_move', description: 'Move a task on the board: place it between after_task_id and before_task_id, optionally in another column (status_id; same workflow rules as a status change).', permission: 'tasks.tasks.update', input: MoveTaskSchema.extend(key.shape),
                handler: (ctx, { id, ...dto }) => this.tasks.move(ctx, id, dto),
            },
            { ...base, name: 'tasks_tasks_activity', description: 'History of a task: status changes with time spent in each status, and audit events (actor, channel, before/changes). Up to 100 of each.', permission: 'tasks.tasks.read', input: key, handler: (ctx, a) => this.tasks.activity(ctx, a.id) },
            { ...base, resource_type: 'membership', name: 'tasks_people_list', description: 'Up to 50 active members for assignee and watcher fields (membership id, name, photo); search matches name or email. Use the ids in assignee_ids.', permission: 'tasks.tasks.read', input: z.object({ search: TaskLookupSchema.shape.search }), handler: async (ctx, a) => this.tasks.people(ctx, a.search) },

            // Comments.
            { ...base, resource_type: 'task_comment', name: 'tasks_comments_list', description: 'Comments of a task, oldest first. Internal comments only with tasks.comments.internal.read (otherwise customer-visible ones and your own).', permission: 'tasks.tasks.read', input: key, handler: (ctx, a) => this.details.listComments(ctx, a.id) },
            {
                ...base, resource_type: 'task_comment', name: 'tasks_comments_update', description: 'Replace the text of one of your own comments on a task.', permission: 'tasks.tasks.update', any_permissions: ['tasks.tasks.create'],
                input: UpdateCommentSchema.extend({ id: key.shape.id, comment_id: z.string().uuid() }),
                handler: (ctx, { id, comment_id, ...dto }) => this.details.updateComment(ctx, id, comment_id, dto),
            },
            {
                ...base, resource_type: 'task_comment', name: 'tasks_comments_delete', description: 'Delete a comment on a task (your own; other people\'s need tasks.tasks.delete).', permission: 'tasks.tasks.update', any_permissions: ['tasks.tasks.create'], sensitive: true,
                input: z.object({ id: key.shape.id, comment_id: z.string().uuid() }),
                handler: (ctx, a) => this.details.deleteComment(ctx, a.id, a.comment_id),
            },

            // Checklist.
            {
                ...base, resource_type: 'task_checklist_item', name: 'tasks_checklist_items_create', description: 'Add an item at the end of a task checklist.', permission: 'tasks.tasks.update',
                input: CreateChecklistItemSchema.extend(key.shape), handler: (ctx, { id, ...dto }) => this.details.addChecklistItem(ctx, id, dto),
            },
            {
                ...base, resource_type: 'task_checklist_item', name: 'tasks_checklist_items_update', description: 'Rename, tick (is_completed) or reorder a checklist item of a task.', permission: 'tasks.tasks.update',
                input: UpdateChecklistItemSchema.extend({ id: key.shape.id, item_id: z.string().uuid() }),
                handler: (ctx, { id, item_id, ...dto }) => this.details.updateChecklistItem(ctx, id, item_id, dto),
            },
            {
                ...base, resource_type: 'task_checklist_item', name: 'tasks_checklist_items_delete', description: 'Remove an item from a task checklist permanently.', permission: 'tasks.tasks.update', sensitive: true,
                input: z.object({ id: key.shape.id, item_id: z.string().uuid() }), handler: (ctx, a) => this.details.deleteChecklistItem(ctx, a.id, a.item_id),
            },

            // Dependencies, watchers, attachments.
            {
                ...base, resource_type: 'task_dependency', name: 'tasks_dependencies_create', description: 'Link this task to target_task_id: type BLOCKS (default, this task blocks the target), RELATED or DUPLICATE_OF.', permission: 'tasks.tasks.update',
                input: CreateDependencySchema.extend(key.shape), handler: (ctx, { id, ...dto }) => this.details.addDependency(ctx, id, dto),
            },
            {
                ...base, resource_type: 'task_dependency', name: 'tasks_dependencies_delete', description: 'Remove a task link (dependency id from dependencies_from / dependencies_to of tasks_tasks_get).', permission: 'tasks.tasks.update', sensitive: true,
                input: z.object({ id: key.shape.id, dependency_id: z.string().uuid() }), handler: (ctx, a) => this.details.removeDependency(ctx, a.id, a.dependency_id),
            },
            { ...base, name: 'tasks_watchers_add', description: 'Watch a task (notified of updates and comments). Without membership_id you watch it yourself; adding someone else needs tasks.tasks.update.', permission: 'tasks.tasks.read', input: WatcherSchema.extend(key.shape), handler: (ctx, a) => this.details.watch(ctx, a.id, a.membership_id) },
            { ...base, name: 'tasks_watchers_remove', description: 'Stop watching a task yourself, or remove another watcher (membership_id; needs tasks.tasks.update).', permission: 'tasks.tasks.read', input: WatcherSchema.extend(key.shape), handler: (ctx, a) => this.details.unwatch(ctx, a.id, a.membership_id) },
            {
                ...base, resource_type: 'task_attachment', name: 'tasks_attachments_url', description: 'Short-lived signed download URL of a task attachment (disposition inline to display, attachment to download).', permission: 'tasks.tasks.read',
                input: z.object({ id: key.shape.id, attachment_id: z.string().uuid(), disposition: z.enum(['inline', 'attachment']).optional() }),
                handler: (ctx, a) => this.details.attachmentUrl(ctx, a.id, a.attachment_id, a.disposition === 'inline' ? 'inline' : 'attachment'),
            },
            {
                ...base, resource_type: 'task_attachment', name: 'tasks_attachments_delete', description: 'Remove an attachment from a task (the document stays in Documents).', permission: 'tasks.tasks.update', sensitive: true,
                input: z.object({ id: key.shape.id, attachment_id: z.string().uuid() }), handler: (ctx, a) => this.details.removeAttachment(ctx, a.id, a.attachment_id),
            },

            // Cycles.
            { ...base, resource_type: 'cycle', name: 'tasks_cycles_get', description: 'Get a cycle with progress, its tasks in board order and a daily burndown.', permission: 'tasks.tasks.read', input: uuidKey, handler: (ctx, a) => this.cycles.get(ctx, a.id) },
            { ...base, resource_type: 'cycle', name: 'tasks_cycles_create', description: 'Create a cycle (sprint) for a team and optionally a project: starts_at, ends_at (YYYY-MM-DD), name (default Cycle <n>), goal.', permission: 'tasks.cycles.manage', input: CreateCycleSchema, handler: (ctx, a) => this.cycles.create(ctx, a) },
            {
                ...base, resource_type: 'cycle', name: 'tasks_cycles_update', description: 'Change the name, goal or dates of a cycle, or its status (ACTIVE starts it, PLANNED, CANCELLED). Complete it with tasks_cycles_complete.', permission: 'tasks.cycles.manage',
                input: UpdateCycleSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.cycles.update(ctx, id, dto),
            },
            {
                ...base, resource_type: 'cycle', name: 'tasks_cycles_complete', description: 'Complete a cycle; unfinished tasks go to the team\'s next cycle (carry_over next) or the backlog (backlog).', permission: 'tasks.cycles.manage',
                input: CompleteCycleSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.cycles.complete(ctx, id, dto),
            },

            // Releases.
            { ...base, resource_type: 'release', name: 'tasks_releases_list', description: 'List releases with team, project, latest deployments and task progress. Filters: team_id, project_id, status (PLANNED, IN_PROGRESS, RELEASED, CANCELLED), search.', permission: 'tasks.tasks.read', input: ReleaseQuerySchema, handler: (ctx, a) => this.releases.list(ctx, a) },
            { ...base, resource_type: 'release', name: 'tasks_releases_get', description: 'Get a release with notes, deployments and its tasks.', permission: 'tasks.tasks.read', input: uuidKey, handler: (ctx, a) => this.releases.get(ctx, a.id) },
            { ...base, resource_type: 'release', name: 'tasks_releases_create', description: 'Create a release (name, version, team, project, milestone, status, target_date, Markdown notes, customer_visible).', permission: 'tasks.releases.manage', input: CreateReleaseSchema, handler: (ctx, a) => this.releases.create(ctx, a) },
            {
                ...base, resource_type: 'release', name: 'tasks_releases_update', description: 'Change a release. status RELEASED marks it shipped (announced to customers when customer_visible); editing notes turns published notes back into a draft (publish with tasks_releases_notes_publish).', permission: 'tasks.releases.manage', sensitive: true,
                input: UpdateReleaseSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.releases.update(ctx, id, dto),
            },
            {
                ...base, resource_type: 'release', name: 'tasks_releases_tasks_add', description: 'Put tasks in a release (moves them from any other release). Needs edit access to every task.', permission: 'tasks.releases.manage',
                input: ReleaseTasksSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.releases.setTasks(ctx, id, dto, true),
            },
            {
                ...base, resource_type: 'release', name: 'tasks_releases_tasks_remove', description: 'Take tasks out of a release.', permission: 'tasks.releases.manage',
                input: ReleaseTasksSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.releases.setTasks(ctx, id, dto, false),
            },
            {
                ...base, resource_type: 'release', name: 'tasks_releases_deployments_create', description: 'Record a deployment of a release to an environment (status PENDING, IN_PROGRESS, SUCCEEDED, FAILED, ROLLED_BACK; url, external_ref, notes).', permission: 'tasks.releases.manage',
                input: CreateDeploymentSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.releases.addDeployment(ctx, id, dto),
            },

            // Workflow setup: statuses, types, labels (06 §3).
            {
                ...base, resource_type: 'task_status', name: 'tasks_statuses_list', description: 'Statuses of one workflow in board order with category, transitions and task counts. team_id for a team workflow; omit or none for the organization-wide one. include_archived=true adds archived statuses.', permission: 'tasks.tasks.read', input: StatusQuerySchema,
                handler: (ctx, q) => this.config.listStatuses(ctx, q.team_id && q.team_id !== 'none' ? q.team_id : null, !!q.include_archived),
            },
            { ...base, resource_type: 'task_status', name: 'tasks_statuses_create', description: 'Add a status to a team workflow (team_id) or the organization-wide one: name, category, color, sort_order, is_default, allowed_transitions (slugs).', permission: 'tasks.workflows.manage', input: CreateTaskStatusSchema, handler: (ctx, a) => this.config.createStatus(ctx, a) },
            { ...base, resource_type: 'task_status', name: 'tasks_statuses_reorder', description: 'Set the board order of one workflow: status_ids in the new order.', permission: 'tasks.workflows.manage', input: ReorderStatusesSchema, handler: (ctx, a) => this.config.reorderStatuses(ctx, a) },
            {
                ...base, resource_type: 'task_status', name: 'tasks_statuses_update', description: 'Change a status: name, category, color, order, default flag or allowed_transitions.', permission: 'tasks.workflows.manage',
                input: UpdateTaskStatusSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.config.updateStatus(ctx, id, dto),
            },
            {
                ...base, resource_type: 'task_status', name: 'tasks_statuses_archive', description: 'Archive an active status, or restore an archived one (toggle). When tasks use it, send replacement_status_id to move them first.', permission: 'tasks.workflows.manage',
                input: ArchiveTaskStatusSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.config.archiveStatus(ctx, id, dto),
            },
            { ...base, resource_type: 'task_type', name: 'tasks_types_create', description: 'Create a task type (name, icon, color, is_default).', permission: 'tasks.workflows.manage', input: CreateTaskTypeSchema, handler: (ctx, a) => this.config.createType(ctx, a) },
            {
                ...base, resource_type: 'task_type', name: 'tasks_types_update', description: 'Change the name, icon, color or default flag of a task type.', permission: 'tasks.workflows.manage',
                input: UpdateTaskTypeSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.config.updateType(ctx, id, dto),
            },
            { ...base, resource_type: 'task_type', name: 'tasks_types_archive', description: 'Archive an active task type, or restore an archived one (toggle). Tasks keep archived types.', permission: 'tasks.workflows.manage', input: uuidKey, handler: (ctx, a) => this.config.archiveType(ctx, a.id) },
            { ...base, resource_type: 'task_label', name: 'tasks_labels_list', description: 'Task labels in name order with color, group (parent) and task counts; include_archived=true adds archived ones. Use the ids for label_ids.', permission: 'tasks.tasks.read', input: ArchivedSchema, handler: (ctx, a) => this.config.listLabels(ctx, !!a.include_archived) },
            { ...base, resource_type: 'task_label', name: 'tasks_labels_create', description: 'Create a task label (name, color, parent_label_id for a label group).', permission: 'tasks.workflows.manage', input: CreateTaskLabelSchema, handler: (ctx, a) => this.config.createLabel(ctx, a) },
            {
                ...base, resource_type: 'task_label', name: 'tasks_labels_update', description: 'Change the name, color or group of a label.', permission: 'tasks.workflows.manage',
                input: UpdateTaskLabelSchema.extend(uuidKey.shape), handler: (ctx, { id, ...dto }) => this.config.updateLabel(ctx, id, dto),
            },
            { ...base, resource_type: 'task_label', name: 'tasks_labels_archive', description: 'Archive an active label, or restore an archived one (toggle). Tasks keep archived labels.', permission: 'tasks.workflows.manage', input: uuidKey, handler: (ctx, a) => this.config.archiveLabel(ctx, a.id) },
        ]);
    }
}
