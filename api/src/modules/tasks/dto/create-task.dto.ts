import { ApiProperty, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { TaskCommentVisibility, TaskDependencyType, TaskPriority } from 'generated/prisma';
import { z } from 'zod';
import { CRM_TASK_LINK_TYPES, type CrmTaskLinkType } from '../utils/task-crm-links.utils';

/** A CRM record the task serves (TaskLink, relation `related`). */
export class TaskRecordLinkDto {
    @ApiProperty({ enum: CRM_TASK_LINK_TYPES })
    @IsIn(CRM_TASK_LINK_TYPES)
    entity_type: CrmTaskLinkType;

    @ApiProperty()
    @IsUUID()
    entity_id: string;
}

export class CreateTaskDto {
    @ApiProperty({ example: 'Build the pricing page' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, description: 'Markdown' })
    @IsOptional()
    @IsString()
    @MaxLength(50000)
    description?: string;

    @ApiProperty({ required: false, description: 'Team (gives the WEB-142 key and the workflow). Defaults to the project team.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    workstream_id?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    milestone_id?: string | null;

    @ApiProperty({ required: false, description: 'Create as a sub-task' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    parent_task_id?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    cycle_id?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    release_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Task type (GET /task-types). Omitted = the default type; null = no type' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    type_id?: string | null;

    @ApiProperty({ required: false, description: 'Defaults to the workflow default status' })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ enum: TaskPriority, required: false })
    @IsOptional()
    @IsEnum(TaskPriority)
    priority?: TaskPriority;

    @ApiProperty({ required: false, type: [String], description: 'Assignee membership ids (replaces the whole list). Assigning someone else needs tasks.tasks.assign' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids?: string[];

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(30)
    @IsUUID('all', { each: true })
    label_ids?: string[];

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsNumber()
    @Min(0)
    @Max(1000)
    estimate_points?: number | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsNumber()
    @Min(0)
    @Max(10000)
    estimate_hours?: number | null;

    @ApiProperty({ required: false, nullable: true, example: '2026-11-20' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    start_date?: string | null;

    @ApiProperty({ required: false, nullable: true, example: '2026-11-28' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    due_date?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    blocked?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    blocked_reason?: string;

    @ApiProperty({ required: false, type: [String], description: 'Starter checklist items' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({ each: true })
    checklist?: string[];

    @ApiProperty({ required: false, type: [String], description: 'Members mentioned in the description (notified)' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false, type: [TaskRecordLinkDto], description: 'CRM records the task serves (company, contact, deal, lead). Needs the read permission of each record.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => TaskRecordLinkDto)
    links?: TaskRecordLinkDto[];
}

export class UpdateTaskDto extends PartialType(OmitType(CreateTaskDto, ['checklist', 'links'] as const)) { }

export class MoveTaskDto {
    @ApiProperty({ required: false, description: 'Target status (column)' })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Place right after this task' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    after_task_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Place right before this task' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    before_task_id?: string | null;
}

export class AssignTaskDto {
    @ApiProperty({ type: [String], description: 'Membership ids; an empty list unassigns' })
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids: string[];
}

export class BulkTaskPatchDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ enum: TaskPriority, required: false })
    @IsOptional()
    @IsEnum(TaskPriority)
    priority?: TaskPriority;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(20)
    @IsUUID('all', { each: true })
    assignee_ids?: string[];

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    cycle_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    due_date?: string | null;
}

export class BulkTaskDto {
    @ApiProperty({ type: [String] })
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    task_ids: string[];

    @ApiProperty({ required: false, type: BulkTaskPatchDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => BulkTaskPatchDto)
    patch?: BulkTaskPatchDto;

    @ApiProperty({ required: false, enum: ['archive', 'restore', 'delete', 'add_labels', 'remove_labels'] })
    @IsOptional()
    @IsIn(['archive', 'restore', 'delete', 'add_labels', 'remove_labels'])
    action?: 'archive' | 'restore' | 'delete' | 'add_labels' | 'remove_labels';

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    label_ids?: string[];
}

@ApiSchema({ name: 'TaskCreateCommentDto' })
export class CreateCommentDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;

    @ApiProperty({ enum: TaskCommentVisibility, required: false })
    @IsOptional()
    @IsEnum(TaskCommentVisibility)
    visibility?: TaskCommentVisibility;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    parent_comment_id?: string;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    mentions?: string[];
}

@ApiSchema({ name: 'TaskUpdateCommentDto' })
export class UpdateCommentDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;
}

export class CreateChecklistItemDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    title: string;
}

export class UpdateChecklistItemDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    title?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    is_completed?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    sort_order?: number;
}

@ApiSchema({ name: 'TaskCreateDependencyDto' })
export class CreateDependencyDto {
    @ApiProperty({ description: 'Other task id' })
    @IsUUID()
    target_task_id: string;

    @ApiProperty({ enum: TaskDependencyType, required: false, description: 'BLOCKS = this task blocks the target' })
    @IsOptional()
    @IsEnum(TaskDependencyType)
    type?: TaskDependencyType;
}

export class WatcherDto {
    @ApiProperty({ required: false, description: 'Defaults to the caller' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;
}

// --- Zod twins for MCP ------------------------------------------------------------------------------

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'YYYY-MM-DD');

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
    due_date: date.nullable().optional(),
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
        due_date: date.nullable().optional(),
    }).optional(),
    action: z.enum(['archive', 'restore', 'delete', 'add_labels', 'remove_labels']).optional(),
    label_ids: z.array(z.string().uuid()).optional(),
});
