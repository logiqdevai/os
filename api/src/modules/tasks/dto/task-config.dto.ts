import { ApiProperty, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { CycleStatus, DeploymentStatus, ReleaseStatus, TaskStatusCategory } from 'generated/prisma';
import { z } from 'zod';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

// --- Workflow ------------------------------------------------------------------------------------

export class CreateTaskStatusDto {
    @ApiProperty({ example: 'QA', description: 'Status name shown on the board (1–60 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;

    @ApiProperty({ enum: TaskStatusCategory, description: 'How the status behaves: `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `BLOCKED`, `DONE` (counts as completed) or `CANCELLED`.' })
    @IsEnum(TaskStatusCategory)
    category: TaskStatusCategory;

    @ApiProperty({ required: false, description: 'Team whose workflow gets the status. Omit for the organization-wide workflow.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, example: 'violet', description: 'Semantic color token, such as `violet` or `success`.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;

    @ApiProperty({ required: false, description: 'Position on the board (lower comes first). Defaults to the end.' })
    @IsOptional()
    @IsInt()
    sort_order?: number;

    @ApiProperty({ required: false, description: 'Makes this the status of new tasks in the workflow, replacing the current default.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Slugs of the statuses a task in this status may move to. Empty allows any.' })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    allowed_transitions?: string[];
}
export class UpdateTaskStatusDto extends PartialType(OmitType(CreateTaskStatusDto, ['team_id'] as const)) { }

export class ArchiveTaskStatusDto {
    @ApiProperty({ required: false, description: 'Active status of the same workflow to move tasks to before archiving. Required when tasks use the status.' })
    @IsOptional()
    @IsUUID()
    replacement_status_id?: string;
}

export class ReorderStatusesDto {
    @ApiProperty({ type: [String], description: 'IDs of the statuses of one workflow, in the new order.' })
    @IsArray()
    @IsUUID('all', { each: true })
    status_ids: string[];
}

export class CreateTaskTypeDto {
    @ApiProperty({ example: 'Bug', description: 'Type name (1–60 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;

    @ApiProperty({ required: false, description: 'Icon name shown next to tasks of this type.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    icon?: string;

    @ApiProperty({ required: false, description: 'Semantic color token.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;

    @ApiProperty({ required: false, description: 'Makes this the type new tasks get when `type_id` is omitted, replacing the current default.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;
}
export class UpdateTaskTypeDto extends PartialType(CreateTaskTypeDto) { }

export class CreateTaskLabelDto {
    @ApiProperty({ example: 'frontend', description: 'Label name (1–60 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;

    @ApiProperty({ required: false, example: 'info', description: 'Semantic color token, such as `info`.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;

    @ApiProperty({ required: false, description: 'Label group (another label) this label belongs to.' })
    @IsOptional()
    @IsUUID()
    parent_label_id?: string;
}
export class UpdateTaskLabelDto extends PartialType(CreateTaskLabelDto) { }

// --- Cycles ----------------------------------------------------------------------------------------

export class CreateCycleDto {
    @ApiProperty({ required: false, description: 'Team the cycle belongs to. Cycles are numbered per team.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Project the cycle belongs to, if any.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, example: 'Sprint 12', description: 'Cycle name. Defaults to `Cycle <number>`.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    name?: string;

    @ApiProperty({ required: false, description: 'What the cycle should achieve (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    goal?: string;

    @ApiProperty({ example: '2026-11-16', description: 'First day of the cycle (`YYYY-MM-DD`).' })
    @IsDateString()
    starts_at: string;

    @ApiProperty({ example: '2026-11-29', description: 'Last day of the cycle (`YYYY-MM-DD`); not before `starts_at`.' })
    @IsDateString()
    ends_at: string;
}

@ApiSchema({ name: 'TaskUpdateCycleDto' })
export class UpdateCycleDto extends PartialType(OmitType(CreateCycleDto, ['team_id', 'project_id'] as const)) {
    @ApiProperty({ enum: [CycleStatus.PLANNED, CycleStatus.ACTIVE, CycleStatus.CANCELLED], required: false, description: '`ACTIVE` starts the cycle (one active cycle per team); `PLANNED` or `CANCELLED` otherwise. Use the complete endpoint to complete it.' })
    @IsOptional()
    @IsIn([CycleStatus.PLANNED, CycleStatus.ACTIVE, CycleStatus.CANCELLED])
    status?: CycleStatus;
}

export class CompleteCycleDto {
    @ApiProperty({ enum: ['next', 'backlog'], description: 'Where unfinished tasks go: `next` (the next planned or active cycle of the team) or `backlog` (no cycle).' })
    @IsIn(['next', 'backlog'])
    carry_over: 'next' | 'backlog';
}

// --- Releases ----------------------------------------------------------------------------------------

export class CreateReleaseDto {
    @ApiProperty({ example: 'Website 2.0', description: 'Release name (1–160 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, example: '2.0.0', description: 'Version label, such as `2.0.0`.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    version?: string;

    @ApiProperty({ required: false, description: 'Team the release belongs to.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Project the release belongs to.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Project milestone the release delivers.' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;

    @ApiProperty({ enum: ReleaseStatus, required: false, description: '`PLANNED` (default), `IN_PROGRESS`, `RELEASED` (sets `released_at`) or `CANCELLED`.' })
    @IsOptional()
    @IsEnum(ReleaseStatus)
    status?: ReleaseStatus;

    @ApiProperty({ required: false, nullable: true, description: 'Planned release date (`YYYY-MM-DD`), or `null`.', example: '2026-12-15' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    target_date?: string | null;

    @ApiProperty({ required: false, description: 'Release notes in Markdown. Editing them on update turns published notes back into a draft.' })
    @IsOptional()
    @IsString()
    @MaxLength(50000)
    notes?: string;

    @ApiProperty({ required: false, description: 'Whether customers can see the release and its notes.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;
}
export class UpdateReleaseDto extends PartialType(CreateReleaseDto) { }

export class ReleaseTasksDto {
    @ApiProperty({ type: [String], description: 'IDs of the tasks to add or remove (UUIDs).' })
    @IsArray()
    @IsUUID('all', { each: true })
    task_ids: string[];
}

export class CreateDeploymentDto {
    @ApiProperty({ example: 'production', description: 'Environment deployed to, such as `production` or `staging`.' })
    @IsString()
    @MinLength(1)
    @MaxLength(40)
    environment: string;

    @ApiProperty({ enum: DeploymentStatus, required: false, description: '`PENDING` (default), `IN_PROGRESS`, `SUCCEEDED`, `FAILED` or `ROLLED_BACK`. A finished status sets `deployed_at`.' })
    @IsOptional()
    @IsEnum(DeploymentStatus)
    status?: DeploymentStatus;

    @ApiProperty({ required: false, description: 'URL of the deployed environment or of the deployment run.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    url?: string;

    @ApiProperty({ required: false, description: 'Reference in an external system, such as a CI run ID or commit SHA.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    external_ref?: string;

    @ApiProperty({ required: false, description: 'Notes about the deployment.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}

// --- Zod twins for MCP (same fields and limits as the DTO classes above) ----------------------------------

const uuid = z.string().uuid();

export const CreateTaskStatusSchema = z.object({
    name: z.string().min(1).max(60),
    category: z.nativeEnum(TaskStatusCategory).describe('BACKLOG, TODO, IN_PROGRESS, IN_REVIEW, BLOCKED, DONE (counts as completed) or CANCELLED'),
    team_id: uuid.optional().describe('Team whose workflow gets the status; omit for the organization-wide workflow'),
    color: z.string().max(20).optional().describe('Semantic color token, such as violet or success'),
    sort_order: z.number().int().optional(),
    is_default: z.boolean().optional().describe('Make this the status of new tasks in the workflow'),
    allowed_transitions: z.array(z.string()).optional().describe('Slugs of the statuses a task in this status may move to; empty allows any'),
});
export const UpdateTaskStatusSchema = CreateTaskStatusSchema.omit({ team_id: true }).partial();
export const ArchiveTaskStatusSchema = z.object({ replacement_status_id: uuid.optional().describe('Active status of the same workflow to move tasks to; required when tasks use the status') });
export const ReorderStatusesSchema = z.object({ status_ids: z.array(uuid).describe('Status ids of one workflow, in the new order') });

export const CreateTaskTypeSchema = z.object({
    name: z.string().min(1).max(60),
    icon: z.string().max(40).optional(),
    color: z.string().max(20).optional(),
    is_default: z.boolean().optional().describe('Make this the type new tasks get when type_id is omitted'),
});
export const UpdateTaskTypeSchema = CreateTaskTypeSchema.partial();

export const CreateTaskLabelSchema = z.object({
    name: z.string().min(1).max(60),
    color: z.string().max(20).optional(),
    parent_label_id: uuid.optional().describe('Label group (another label) this label belongs to'),
});
export const UpdateTaskLabelSchema = CreateTaskLabelSchema.partial();

export const CreateCycleSchema = z.object({
    team_id: uuid.optional().describe('Team the cycle belongs to; cycles are numbered per team'),
    project_id: uuid.optional(),
    name: z.string().max(120).optional().describe('Defaults to Cycle <number>'),
    goal: z.string().max(2000).optional(),
    starts_at: dateString.describe('First day (YYYY-MM-DD)'),
    ends_at: dateString.describe('Last day (YYYY-MM-DD), not before starts_at'),
});
export const UpdateCycleSchema = CreateCycleSchema.omit({ team_id: true, project_id: true }).partial().extend({
    status: z.enum([CycleStatus.PLANNED, CycleStatus.ACTIVE, CycleStatus.CANCELLED]).optional().describe('ACTIVE starts the cycle (one active cycle per team)'),
});
export const CompleteCycleSchema = z.object({ carry_over: z.enum(['next', 'backlog']).describe('Unfinished tasks go to the next cycle of the team (next) or the backlog') });

export const CreateReleaseSchema = z.object({
    name: z.string().min(1).max(160),
    version: z.string().max(40).optional(),
    team_id: uuid.optional(),
    project_id: uuid.optional(),
    milestone_id: uuid.optional(),
    status: z.nativeEnum(ReleaseStatus).optional().describe('PLANNED (default), IN_PROGRESS, RELEASED (sets released_at) or CANCELLED'),
    target_date: dateString.nullable().optional(),
    notes: z.string().max(50000).optional().describe('Markdown; editing them turns published notes back into a draft'),
    customer_visible: z.boolean().optional(),
});
export const UpdateReleaseSchema = CreateReleaseSchema.partial();
export const ReleaseTasksSchema = z.object({ task_ids: z.array(uuid).describe('Task uuids') });

export const CreateDeploymentSchema = z.object({
    environment: z.string().min(1).max(40).describe('Such as production or staging'),
    status: z.nativeEnum(DeploymentStatus).optional().describe('PENDING (default), IN_PROGRESS, SUCCEEDED, FAILED or ROLLED_BACK'),
    url: z.string().max(2000).optional(),
    external_ref: z.string().max(200).optional().describe('CI run id or commit SHA'),
    notes: z.string().max(2000).optional(),
});
