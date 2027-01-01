import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CalculationMode, ProjectHealth, ProjectPriority, ProjectVisibility } from 'generated/prisma';
import { z } from 'zod';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

export class CreateProjectDto {
    @ApiProperty({ example: 'Acme website relaunch', description: 'Project name, 1 to 200 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, example: 'ACME-WEB', description: 'Short project code, unique in the organization (also against projects in the trash), up to 40 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    code?: string;

    @ApiProperty({ required: false, description: 'Project description, up to 20000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(20000)
    description?: string;

    @ApiProperty({ required: false, description: "Project type (UUID). When creating from a template, defaults to the template's type." })
    @IsOptional()
    @IsUUID()
    type_id?: string;

    @ApiProperty({ required: false, description: "Project status (UUID). Defaults to the organization's default status. On update, the new status must be an allowed transition from the current one." })
    @IsOptional()
    @IsUUID()
    status_id?: string;

    @ApiProperty({ required: false, description: "Customer: the CRM company the project is delivered for (UUID). Leave empty for internal projects. Defaults to the deal's company when `deal_id` is given." })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the project owner (project manager). Defaults to you on create.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: "Team that delivers the project (UUID). Tasks created from a template are numbered with this team's task key." })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Branch the project belongs to (UUID). Used for branch-scoped access.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: "Create the project from this active template (UUID): its current version's milestones, workstreams, deliverables, checklists and tasks are copied. Create only." })
    @IsOptional()
    @IsUUID()
    template_id?: string;

    @ApiProperty({ required: false, description: "CRM deal this project delivers (UUID). The deal is linked to the new project and the customer defaults to the deal's company. Needs `crm.deals.read`; the deal must not have a project yet. Create only." })
    @IsOptional()
    @IsUUID()
    deal_id?: string;

    @ApiProperty({ required: false, description: "Contract this project delivers (UUID). The contract is linked to the new project as its primary project and the customer defaults to the contract's primary company. Needs `contracts.contracts.update`; the contract must be in your contract scope. Create only." })
    @IsOptional()
    @IsUUID()
    contract_id?: string;

    @ApiProperty({ enum: ProjectPriority, required: false, description: 'Priority: `CRITICAL`, `HIGH`, `MEDIUM` (default) or `LOW`.' })
    @IsOptional()
    @IsEnum(ProjectPriority)
    priority?: ProjectPriority;

    @ApiProperty({ enum: ProjectVisibility, required: false, description: '`INTERNAL` (default) or `CUSTOMER_VISIBLE`. Customer-visible projects can share milestones, deliverables and status updates with the customer in the Customer Portal.' })
    @IsOptional()
    @IsEnum(ProjectVisibility)
    visibility?: ProjectVisibility;

    @ApiProperty({ enum: ProjectHealth, required: false, description: 'Delivery health: `HEALTHY`, `AT_RISK`, `BLOCKED`, `CRITICAL` or `UNKNOWN` (default).' })
    @IsOptional()
    @IsEnum(ProjectHealth)
    health?: ProjectHealth;

    @ApiProperty({ enum: CalculationMode, required: false, description: 'How health is determined: `MANUAL`, `AUTOMATIC` or `HYBRID` (default).' })
    @IsOptional()
    @IsEnum(CalculationMode)
    health_mode?: CalculationMode;

    @ApiProperty({ required: false, description: 'Why the project has its current health, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    health_reason?: string;

    @ApiProperty({ required: false, description: 'Progress from 0 to 100.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    progress_percent?: number;

    @ApiProperty({ enum: CalculationMode, required: false, description: 'How progress is determined: `MANUAL`, `AUTOMATIC` (default) or `HYBRID`.' })
    @IsOptional()
    @IsEnum(CalculationMode)
    progress_mode?: CalculationMode;

    @ApiProperty({ required: false, example: '2026-11-15', description: 'Planned start date (`YYYY-MM-DD` or ISO 8601). Template dates are calculated from it.' })
    @IsOptional()
    @IsDateString()
    planned_start?: string;

    @ApiProperty({ required: false, example: '2026-11-18', description: 'Actual start date. Set automatically when the project first moves into an in-progress status.' })
    @IsOptional()
    @IsDateString()
    actual_start?: string;

    @ApiProperty({ required: false, example: '2027-02-28', description: 'Target completion date.' })
    @IsOptional()
    @IsDateString()
    target_completion?: string;

    @ApiProperty({ required: false, example: '2027-02-14', description: 'Internal deadline.' })
    @IsOptional()
    @IsDateString()
    internal_deadline?: string;

    @ApiProperty({ required: false, example: '2027-02-28', description: 'Deadline agreed with the customer.' })
    @IsOptional()
    @IsDateString()
    customer_deadline?: string;

    @ApiProperty({ required: false, example: '2027-01-15', description: 'Next scheduled project review date.' })
    @IsOptional()
    @IsDateString()
    review_date?: string;

    @ApiProperty({ required: false, description: 'Hour budget. Needs `projects.projects.manage_budgets`.' })
    @IsOptional()
    @IsNumber()
    @Min(0)
    budget_hours?: number;

    @ApiProperty({ required: false, description: 'Money budget in `currency`. Needs `projects.projects.manage_budgets`; returned as `null` to callers without `projects.finance.read`.' })
    @IsOptional()
    @IsNumber()
    @Min(0)
    budget_amount?: number;

    @ApiProperty({ required: false, example: 'EUR', description: 'ISO 4217 currency code of the budget. Needs `projects.projects.manage_budgets`.' })
    @IsOptional()
    @Length(3, 3)
    currency?: string;

    @ApiProperty({ required: false, description: 'Color token used for the project in lists and timelines, up to 20 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;

    @ApiProperty({ required: false, description: 'Icon name, up to 40 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    icon?: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs to add as project members on create (up to 100). Needs `projects.members.manage` or `projects.projects.manage_members`. Ignored on update.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(100)
    @IsUUID('all', { each: true })
    member_ids?: string[];
}

export class UpdateProjectDto extends PartialType(CreateProjectDto) { }

export class AddProjectMemberDto {
    @ApiProperty({ description: 'Membership ID of the organization member to add.' })
    @IsUUID()
    membership_id: string;

    @ApiProperty({ required: false, example: 'Developer', description: 'Free-text role on this project, up to 60 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    role_label?: string;

    @ApiProperty({ required: false, description: 'Project role (UUID): a role of the organization or a system role.' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, description: "Share of the person's time planned for this project, 0 to 100." })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    allocation_percent?: number;
}

export class UpdateProjectMemberDto {
    @ApiProperty({ required: false, description: 'Free-text role on this project, up to 60 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    role_label?: string;

    @ApiProperty({ required: false, description: 'Project role (UUID).' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, description: "Share of the person's time planned for this project, 0 to 100." })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    allocation_percent?: number;

    @ApiProperty({ required: false, description: '`false` marks the person as having left the project; `true` brings them back.' })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;
}

export class ReopenProjectDto {
    @ApiProperty({ required: false, description: 'Why the project is reopened, up to 2000 characters. Stored in the audit event.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    reason?: string;
}

/** Zod twin of CreateProjectDto for MCP tools (same rules). */
export const CreateProjectSchema = z.object({
    name: z.string().min(1).max(200),
    code: z.string().max(40).optional(),
    description: z.string().max(20000).optional(),
    type_id: z.string().uuid().optional(),
    status_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    template_id: z.string().uuid().optional(),
    deal_id: z.string().uuid().optional().describe('CRM deal this project delivers; linked to the project, customer defaults to the deal company'),
    contract_id: z.string().uuid().optional().describe('Contract this project delivers; linked as its primary project, customer defaults to the contract customer (needs contracts.contracts.update)'),
    priority: z.nativeEnum(ProjectPriority).optional(),
    visibility: z.nativeEnum(ProjectVisibility).optional(),
    health: z.nativeEnum(ProjectHealth).optional(),
    health_reason: z.string().max(2000).optional(),
    progress_percent: z.number().int().min(0).max(100).optional(),
    planned_start: dateString.optional(),
    target_completion: dateString.optional(),
    customer_deadline: dateString.optional(),
    budget_hours: z.number().min(0).optional(),
    budget_amount: z.number().min(0).optional(),
    currency: z.string().length(3).optional(),
    member_ids: z.array(z.string().uuid()).max(100).optional(),
});

export const UpdateProjectSchema = CreateProjectSchema.partial().omit({ template_id: true, deal_id: true, contract_id: true }).extend({ id: z.string().uuid() });

/** Zod twins of the member and reopen DTOs for MCP tools (id = project, membership_id = the person). */
export const AddProjectMemberSchema = z.object({
    id: z.string().uuid().describe('ID of the project (UUID).'),
    membership_id: z.string().uuid().describe('Membership ID of the organization member to add.'),
    role_label: z.string().max(60).optional(),
    role_id: z.string().uuid().optional().describe('Project role (UUID).'),
    allocation_percent: z.number().int().min(0).max(100).optional(),
});

export const UpdateProjectMemberSchema = z.object({
    id: z.string().uuid().describe('ID of the project (UUID).'),
    membership_id: z.string().uuid().describe("The person's organization membership ID, not the project member row."),
    role_label: z.string().max(60).optional(),
    role_id: z.string().uuid().optional(),
    allocation_percent: z.number().int().min(0).max(100).optional(),
    is_active: z.boolean().optional().describe('false marks the person as having left the project; true brings them back.'),
});

export const RemoveProjectMemberSchema = UpdateProjectMemberSchema.pick({ id: true, membership_id: true });

export const ReopenProjectSchema = z.object({
    id: z.string().uuid().describe('ID of the project (UUID).'),
    reason: z.string().max(2000).optional().describe('Why the project is reopened. Stored in the audit event.'),
});
