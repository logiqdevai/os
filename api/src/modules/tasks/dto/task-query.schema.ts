import { z } from 'zod';
import { CycleStatus, ReleaseStatus, TaskPriority, TaskStatusCategory } from 'generated/prisma';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { CRM_TASK_LINK_TYPES } from '../utils/task-crm-links.utils';

/** `uuid`, `me` (the caller) or `none` (unset). */
const ref = z.union([z.string().uuid(), z.literal('me'), z.literal('none')]);
const idOrNone = z.union([z.string().uuid(), z.literal('none')]);

export const TaskQuerySchema = BaseListQuerySchema.extend({
    /** Assigned to me (primary or additional assignee). */
    mine: boolish.describe('`true` for tasks assigned to you (as one of the assignees).'),
    assignee: ref.optional().describe('Tasks assigned to this member: a membership ID, `me`, or `none` for unassigned tasks.'),
    reporter: ref.optional().describe('Tasks created by this member: a membership ID or `me`.'),
    status_id: csv(z.string().uuid()).describe('Status IDs, comma-separated.'),
    status_category: csv(z.nativeEnum(TaskStatusCategory)).describe('Status categories, comma-separated: `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED`, `DONE`, `CANCELLED`.'),
    label_id: csv(z.string().uuid()).describe('Label IDs, comma-separated; matches tasks with any of them.'),
    priority: csv(z.nativeEnum(TaskPriority)).describe('Priorities, comma-separated: `NONE`, `LOW`, `MEDIUM`, `HIGH`, `URGENT`.'),
    type_id: z.string().uuid().optional().describe('Task type ID.'),
    team_id: idOrNone.optional().describe('Team ID, or `none` for tasks without a team.'),
    project_id: idOrNone.optional().describe('Project ID, or `none` for tasks without a project.'),
    milestone_id: z.string().uuid().optional().describe('Project milestone ID.'),
    cycle_id: idOrNone.optional().describe('Cycle ID, or `none` for tasks in the backlog.'),
    release_id: idOrNone.optional().describe('Release ID, or `none` for tasks not in a release.'),
    /** `none` = top-level tasks only. */
    parent_task_id: idOrNone.optional().describe('Parent task ID for its sub-tasks, or `none` for top-level tasks only.'),
    due: z.enum(['overdue', 'today', 'week', 'none', 'any']).optional().describe('Due date filter: `overdue` (past due and still open), `today`, `week` (today to 7 days ahead), `none` (no due date) or `any` (has a due date).'),
    blocked: boolish.describe('`true` for blocked tasks only, `false` to exclude them.'),
    customer_visible: boolish.describe('`true` for tasks customers can see, `false` for internal ones.'),
    /** Hide DONE / CANCELLED. */
    open: boolish.describe('`true` to hide done and cancelled tasks.'),
    archived: boolish.describe('`true` to list archived tasks instead of active ones.'),
    /** Tasks linked (TaskLink) to this CRM record; both fields go together. */
    linked_entity_type: z.enum(CRM_TASK_LINK_TYPES).optional().describe('Type of a linked CRM record: `CRM_COMPANY`, `CRM_CONTACT`, `CRM_DEAL` or `CRM_LEAD`. Send with `linked_entity_id`.'),
    linked_entity_id: z.string().uuid().optional().describe('ID of the linked CRM record. Send with `linked_entity_type`.'),
});
export type TaskQuery = z.infer<typeof TaskQuerySchema>;

export const BoardQuerySchema = TaskQuerySchema.omit({ page: true, limit: true }).extend({
    team_id: idOrNone.optional().describe('Team whose board to show. Omit or `none` for tasks without a team.'),
    limit: z.coerce.number().int().min(1).max(1000).optional().default(500).describe('Maximum number of tasks returned (1–1000, default 500).'),
});
export type BoardQuery = z.infer<typeof BoardQuerySchema>;

export const TaskLookupSchema = z.object({
    search: z.string().trim().optional().describe('Text to match in the title, description or task number (such as `142` or `WEB-142`). For people: name or email.'),
    project_id: z.string().uuid().optional().describe('Only tasks of this project.'),
    open: boolish.describe('`true` to hide done and cancelled tasks.'),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20).describe('Maximum number of results (1–50, default 20).'),
});
export type TaskLookupQuery = z.infer<typeof TaskLookupSchema>;

export const TaskWorkloadSchema = z.object({
    team_id: z.string().uuid().optional().describe('Only tasks of this team.'),
    cycle_id: z.string().uuid().optional().describe('Only tasks in this cycle.'),
    project_id: z.string().uuid().optional().describe('Only tasks of this project.'),
});
export type TaskWorkloadQuery = z.infer<typeof TaskWorkloadSchema>;

export const StatusQuerySchema = z.object({
    /** Team workflow; omit (or `none`) for the organization-wide workflow. */
    team_id: idOrNone.optional().describe('Team whose workflow to return. Omit or `none` for the organization-wide workflow.'),
    include_archived: boolish.describe('`true` to include archived statuses.'),
});
export type StatusQuery = z.infer<typeof StatusQuerySchema>;

export const CycleQuerySchema = BaseListQuerySchema.extend({
    team_id: z.string().uuid().optional().describe('Only cycles of this team.'),
    project_id: z.string().uuid().optional().describe('Only cycles of this project.'),
    status: csv(z.nativeEnum(CycleStatus)).describe('Statuses, comma-separated: `PLANNED`, `ACTIVE`, `COMPLETED`, `CANCELLED`.'),
});
export type CycleQuery = z.infer<typeof CycleQuerySchema>;

export const ReleaseQuerySchema = BaseListQuerySchema.extend({
    team_id: z.string().uuid().optional().describe('Only releases of this team.'),
    project_id: z.string().uuid().optional().describe('Only releases of this project.'),
    status: csv(z.nativeEnum(ReleaseStatus)).describe('Statuses, comma-separated: `PLANNED`, `IN_PROGRESS`, `RELEASED`, `CANCELLED`.'),
});
export type ReleaseQuery = z.infer<typeof ReleaseQuerySchema>;
