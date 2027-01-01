import { ApiProperty, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { TaskCommentVisibility, TaskDependencyType, TaskPriority } from 'generated/prisma';
import { z } from 'zod';
import { CRM_TASK_LINK_TYPES, type CrmTaskLinkType } from '../utils/task-crm-links.utils';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

/** A CRM record the task serves (TaskLink, relation `related`). */
export class TaskRecordLinkDto {
    @ApiProperty({ enum: CRM_TASK_LINK_TYPES, description: 'Type of the CRM record: `CRM_COMPANY`, `CRM_CONTACT`, `CRM_DEAL` or `CRM_LEAD`.' })
    @IsIn(CRM_TASK_LINK_TYPES)
    entity_type: CrmTaskLinkType;

    @ApiProperty({ description: 'ID of the CRM record (UUID).' })
    @IsUUID()
    entity_id: string;
}

export class CreateTaskDto {
    @ApiProperty({ example: 'Build the pricing page', description: 'Task description in Markdown (up to 50,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, description: 'Markdown' })
    @IsOptional()
    @IsString()
    @MaxLength(50000)
    description?: string;

    @ApiProperty({ required: false, description: "Team that owns the task. It gives the identifier prefix (such as `WEB` in `WEB-142`) and the workflow. Defaults to the parent task's team, then the project's team." })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: "Project the task belongs to. For a sub-task it defaults to the parent's project. `null` for none." })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, description: 'Workstream of the project the task belongs to, or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    workstream_id?: string | null;

    @ApiProperty({ required: false, description: 'Project milestone the task counts towards; it must belong to `project_id`. `null` for none.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    milestone_id?: string | null;

    @ApiProperty({ required: false, description: 'Parent task ID; makes this task a sub-task. `null` for a top-level task.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    parent_task_id?: string | null;

    @ApiProperty({ required: false, description: 'Cycle (sprint) the task is planned in, or `null` for the backlog.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    cycle_id?: string | null;

    @ApiProperty({ required: false, description: 'Release the task ships in, or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    release_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Task type ID (see the task types endpoint). Omit it for the default type; send `null` for no type.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    type_id?: string | null;

    @ApiProperty({ required: false, description: "Status in the task's team workflow. Defaults to the workflow's default status." })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ enum: TaskPriority, required: false, description: 'Priority: `NONE` (default), `LOW`, `MEDIUM`, `HIGH` or `URGENT`.', example: 'HIGH' })
    @IsOptional()
    @IsEnum(TaskPriority)
    priority?: TaskPriority;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of the assignees (not user IDs), up to 20. On update this replaces the whole list. Assigning anyone other than yourself needs `tasks.tasks.assign`.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Label IDs, up to 30. On update this replaces the whole list.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(30)
    @IsUUID('all', { each: true })
    label_ids?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'Estimate in story points (0–1000), or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsNumber()
    @Min(0)
    @Max(1000)
    estimate_points?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Estimate in hours (0–10,000), or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsNumber()
    @Min(0)
    @Max(10000)
    estimate_hours?: number | null;

    @ApiProperty({ required: false, nullable: true, example: '2026-11-20', description: 'Planned start date (`YYYY-MM-DD`), or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    start_date?: string | null;

    @ApiProperty({ required: false, nullable: true, example: '2026-11-28', description: 'Due date (`YYYY-MM-DD`), or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    due_date?: string | null;

    @ApiProperty({ required: false, description: 'Whether customers can see the task in their portal. Default `false`; needed for customer-visible comments.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'Marks the task as blocked. Moving the task to a done status clears it.' })
    @IsOptional()
    @IsBoolean()
    blocked?: boolean;

    @ApiProperty({ required: false, description: 'Why the task is blocked (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    blocked_reason?: string;

    @ApiProperty({ required: false, type: [String], description: "Titles of the starting checklist items, up to 50. Defaults to the task type's checklist template." })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({ each: true })
    checklist?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of members mentioned in the description; they are notified.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false, type: [TaskRecordLinkDto], description: 'CRM records the task serves (companies, contacts, deals, leads), up to 10. Needs read access to each record. Create only.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => TaskRecordLinkDto)
    links?: TaskRecordLinkDto[];
}

export class UpdateTaskDto extends PartialType(OmitType(CreateTaskDto, ['checklist', 'links'] as const)) { }

export class MoveTaskDto {
    @ApiProperty({ required: false, description: 'Status (board column) to move the task to. Omit to only reorder within the current column.' })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Place the task right after this task. Omit or `null` at the start of the column.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    after_task_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Place the task right before this task. Omit or `null` at the end of the column.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    before_task_id?: string | null;
}

export class AssignTaskDto {
    @ApiProperty({ type: [String], description: 'Membership IDs of the new assignees (up to 20); replaces the current list. An empty list unassigns everyone.' })
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids: string[];
}

export class BulkTaskPatchDto {
    @ApiProperty({ required: false, description: "New status; it must be in each task's workflow and an allowed transition." })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ enum: TaskPriority, required: false, description: 'New priority.' })
    @IsOptional()
    @IsEnum(TaskPriority)
    priority?: TaskPriority;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs that replace the assignees of each task.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'Cycle to plan the tasks in, or `null` to move them to the backlog.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    cycle_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project to move the tasks to, or `null` to remove them from their project.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'New due date (`YYYY-MM-DD`), or `null` to clear it.', example: '2026-11-28' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    due_date?: string | null;
}

export class BulkTaskDto {
    @ApiProperty({ type: [String], description: 'IDs of the tasks to change (UUIDs), up to 200.' })
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    task_ids: string[];

    @ApiProperty({ required: false, type: BulkTaskPatchDto, description: 'Field changes applied to every task.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => BulkTaskPatchDto)
    patch?: BulkTaskPatchDto;

    @ApiProperty({ required: false, enum: ['archive', 'restore', 'delete', 'add_labels', 'remove_labels'], description: '`archive`, `restore` (unarchive), `delete` (move to the trash), `add_labels` or `remove_labels` (with `label_ids`).' })
    @IsOptional()
    @IsIn(['archive', 'restore', 'delete', 'add_labels', 'remove_labels'])
    action?: 'archive' | 'restore' | 'delete' | 'add_labels' | 'remove_labels';

    @ApiProperty({ required: false, type: [String], description: 'Labels to add or remove with the `add_labels` and `remove_labels` actions.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    label_ids?: string[];
}

@ApiSchema({ name: 'TaskCreateCommentDto' })
export class CreateCommentDto {
    @ApiProperty({ description: 'Comment text (1–20,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;

    @ApiProperty({ enum: TaskCommentVisibility, required: false, description: '`INTERNAL` (default, team only) or `CUSTOMER_VISIBLE` (also shown in the customer portal; the task must be customer-visible).' })
    @IsOptional()
    @IsEnum(TaskCommentVisibility)
    visibility?: TaskCommentVisibility;

    @ApiProperty({ required: false, description: 'ID of the comment this one replies to.' })
    @IsOptional()
    @IsUUID()
    parent_comment_id?: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of the members mentioned; they are notified.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentions?: string[];
}

@ApiSchema({ name: 'TaskUpdateCommentDto' })
export class UpdateCommentDto {
    @ApiProperty({ description: 'New comment text (1–20,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;
}

export class CreateChecklistItemDto {
    @ApiProperty({ description: 'Text of the checklist item (1–500 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    title: string;
}

export class UpdateChecklistItemDto {
    @ApiProperty({ required: false, description: 'New text of the item (1–500 characters).' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    title?: string;

    @ApiProperty({ required: false, description: '`true` to tick the item, `false` to untick it.' })
    @IsOptional()
    @IsBoolean()
    is_completed?: boolean;

    @ApiProperty({ required: false, description: 'Position of the item in the checklist (lower comes first).' })
    @IsOptional()
    @IsInt()
    sort_order?: number;
}

@ApiSchema({ name: 'TaskCreateDependencyDto' })
export class CreateDependencyDto {
    @ApiProperty({ description: 'ID of the other task (UUID).' })
    @IsUUID()
    target_task_id: string;

    @ApiProperty({ enum: TaskDependencyType, required: false, description: '`BLOCKS` (default: this task blocks the target), `RELATED`, or `DUPLICATE_OF` (this task duplicates the target).' })
    @IsOptional()
    @IsEnum(TaskDependencyType)
    type?: TaskDependencyType;
}

export class WatcherDto {
    @ApiProperty({ required: false, description: 'Membership ID of the member to add as a watcher. Defaults to you.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;
}

// --- Zod twins for MCP ------------------------------------------------------------------------------

export const CreateTaskSchema = z.object({
    title: z.string().min(1).max(300),
    description: z.string().max(50000).optional(),
    team_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional(),
    milestone_id: z.string().uuid().optional(),
    parent_task_id: z.string().uuid().optional(),
    cycle_id: z.string().uuid().optional(),
    type_id: z.string().uuid().optional().describe('Task type id (tasks_types_list); defaults to the default type'),
    status_id: z.string().uuid().optional(),
    priority: z.nativeEnum(TaskPriority).optional(),
    assignee_ids: z.array(z.string().uuid()).max(20).optional().describe('Membership ids of the assignees (not user ids)'),
    label_ids: z.array(z.string().uuid()).max(30).optional(),
    estimate_points: z.number().min(0).max(1000).nullable().optional(),
    due_date: dateString.nullable().optional(),
    customer_visible: z.boolean().optional(),
    checklist: z.array(z.string().max(500)).max(50).optional(),
    links: z.array(z.object({ entity_type: z.enum(CRM_TASK_LINK_TYPES), entity_id: z.string().uuid() })).max(10).optional()
        .describe('CRM records the task serves: CRM_COMPANY, CRM_CONTACT, CRM_DEAL or CRM_LEAD ids. Needs the read permission of each record.'),
});

export const UpdateTaskSchema = CreateTaskSchema.omit({ checklist: true, links: true }).partial().extend({
    id: z.string().min(1).describe('Task id or identifier such as WEB-142'),
    project_id: z.string().uuid().nullable().optional(),
    cycle_id: z.string().uuid().nullable().optional(),
    milestone_id: z.string().uuid().nullable().optional(),
    type_id: z.string().uuid().nullable().optional().describe('Task type id (tasks_types_list); null clears it'),
    blocked: z.boolean().optional(),
    blocked_reason: z.string().max(2000).optional(),
});

export const AssignTaskSchema = z.object({ id: z.string().min(1).describe('Task id or identifier'), assignee_ids: z.array(z.string().uuid()).max(20).describe('Membership ids; empty array unassigns') });

export const CommentTaskSchema = z.object({
    id: z.string().min(1).describe('Task id or identifier'),
    body: z.string().min(1).max(20000),
    visibility: z.nativeEnum(TaskCommentVisibility).optional(),
    mentions: z.array(z.string().uuid()).optional(),
});

export const BulkTaskSchema = z.object({
    task_ids: z.array(z.string().uuid()).min(1).max(200),
    patch: z.object({
        status_id: z.string().uuid().optional(),
        priority: z.nativeEnum(TaskPriority).optional(),
        assignee_ids: z.array(z.string().uuid()).max(20).optional(),
        cycle_id: z.string().uuid().nullable().optional(),
        project_id: z.string().uuid().nullable().optional(),
        due_date: dateString.nullable().optional(),
    }).optional(),
    action: z.enum(['archive', 'restore', 'delete', 'add_labels', 'remove_labels']).optional(),
    label_ids: z.array(z.string().uuid()).optional(),
});

export const MoveTaskSchema = z.object({
    status_id: z.string().uuid().optional().describe('Board column (status) to move to; omit to only reorder'),
    after_task_id: z.string().uuid().nullable().optional().describe('Place right after this task'),
    before_task_id: z.string().uuid().nullable().optional().describe('Place right before this task'),
});

export const UpdateCommentSchema = z.object({ body: z.string().min(1).max(20000) });

export const CreateChecklistItemSchema = z.object({ title: z.string().min(1).max(500) });

export const UpdateChecklistItemSchema = z.object({
    title: z.string().min(1).max(500).optional(),
    is_completed: z.boolean().optional(),
    sort_order: z.number().int().optional(),
});

export const CreateDependencySchema = z.object({
    target_task_id: z.string().uuid(),
    type: z.nativeEnum(TaskDependencyType).optional().describe('BLOCKS (default: this task blocks the target), RELATED or DUPLICATE_OF'),
});

export const WatcherSchema = z.object({ membership_id: z.string().uuid().optional().describe('Member to add or remove; defaults to you') });
