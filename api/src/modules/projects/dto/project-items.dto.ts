import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
    DeliverableApprovalMode,
    DeliverableStatus,
    DependencyItemType,
    DependencyStatus,
    DependencyType,
    ProjectChangeRequestStatus,
    ProjectHealth,
    ProjectIssueKind,
    ProjectIssueStatus,
    ProjectItemStatus,
    ProjectPriority,
    RiskStatus,
    Severity,
} from 'generated/prisma';
import { z } from 'zod';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

// --- Milestones ----------------------------------------------------------------------------

export class CreateMilestoneDto {
    @ApiProperty({ example: 'Design sign-off', description: 'Milestone name, 1 to 200 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'Description, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the milestone owner. They are notified when the milestone is created.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: 'Workstream of the same project the milestone belongs to (UUID).' })
    @IsOptional()
    @IsUUID()
    workstream_id?: string;

    @ApiProperty({ enum: ProjectItemStatus, required: false, description: '`PLANNED`, `IN_PROGRESS`, `AT_RISK`, `COMPLETED` or `CANCELLED`. `COMPLETED` sets `completed_at`, 100% progress and `actual_date`.' })
    @IsOptional()
    @IsEnum(ProjectItemStatus)
    status?: ProjectItemStatus;

    @ApiProperty({ required: false, example: '2026-12-01', description: 'Planned date (`YYYY-MM-DD` or ISO 8601). Used for ordering, the timeline and overdue checks.' })
    @IsOptional()
    @IsDateString()
    planned_date?: string;

    @ApiProperty({ required: false, example: '2026-12-03', description: 'Date the milestone was actually reached. Defaults to today when the milestone is completed.' })
    @IsOptional()
    @IsDateString()
    actual_date?: string;

    @ApiProperty({ required: false, description: 'Progress from 0 to 100.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    progress_percent?: number;

    @ApiProperty({ required: false, description: 'Show the milestone to the customer in the Customer Portal.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'Completing this milestone triggers invoicing in Billing.' })
    @IsOptional()
    @IsBoolean()
    is_billing_milestone?: boolean;

    @ApiProperty({ required: false, description: 'Internal notes, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    notes?: string;

    @ApiProperty({ required: false, description: 'Position among milestones with the same planned date.' })
    @IsOptional()
    @IsInt()
    sort_order?: number;
}
export class UpdateMilestoneDto extends PartialType(CreateMilestoneDto) { }

// --- Workstreams ---------------------------------------------------------------------------

export class CreateWorkstreamDto {
    @ApiProperty({ example: 'Frontend', description: 'Workstream name, 1 to 200 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'Description, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the workstream lead.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ enum: ProjectItemStatus, required: false, description: '`PLANNED`, `IN_PROGRESS`, `AT_RISK`, `COMPLETED` or `CANCELLED`.' })
    @IsOptional()
    @IsEnum(ProjectItemStatus)
    status?: ProjectItemStatus;

    @ApiProperty({ required: false, example: '2026-12-01', description: 'Planned start date (`YYYY-MM-DD` or ISO 8601).' })
    @IsOptional()
    @IsDateString()
    planned_start?: string;

    @ApiProperty({ required: false, example: '2027-01-31', description: 'Planned end date (`YYYY-MM-DD` or ISO 8601).' })
    @IsOptional()
    @IsDateString()
    planned_end?: string;

    @ApiProperty({ required: false, description: 'Color token used for the workstream bar on the timeline, up to 20 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;
}
export class UpdateWorkstreamDto extends PartialType(CreateWorkstreamDto) { }

// --- Deliverables --------------------------------------------------------------------------

export class CreateDeliverableDto {
    @ApiProperty({ example: 'Homepage design (Figma)', description: 'Deliverable name, 1 to 200 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'Description, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, description: 'Milestone of the same project the deliverable is due for (UUID).' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;

    @ApiProperty({ required: false, description: 'Workstream of the same project (UUID).' })
    @IsOptional()
    @IsUUID()
    workstream_id?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the person responsible.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ enum: DeliverableStatus, required: false, description: '`PLANNED`, `IN_PROGRESS`, `READY_FOR_REVIEW` or `CANCELLED`. Submission, acceptance, rejection and change requests are set through the submit and review endpoints.' })
    @IsOptional()
    @IsIn([DeliverableStatus.PLANNED, DeliverableStatus.IN_PROGRESS, DeliverableStatus.READY_FOR_REVIEW, DeliverableStatus.CANCELLED])
    status?: DeliverableStatus;

    @ApiProperty({ required: false, example: '2026-12-15', description: 'Due date (`YYYY-MM-DD` or ISO 8601).' })
    @IsOptional()
    @IsDateString()
    due_date?: string;

    @ApiProperty({ required: false, description: 'Show the deliverable in the Customer Portal, where the customer can review and approve it.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ enum: DeliverableApprovalMode, required: false, description: 'For customer approval: `ANY_ONE` (one approver is enough) or `ALL` (every approver must accept).' })
    @IsOptional()
    @IsEnum(DeliverableApprovalMode)
    approval_mode?: DeliverableApprovalMode;

    @ApiProperty({ required: false, type: [String], description: 'IDs of the documents that make up the deliverable.' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    document_ids?: string[];
}
export class UpdateDeliverableDto extends PartialType(CreateDeliverableDto) { }

export class ReviewDeliverableDto {
    @ApiProperty({ enum: [DeliverableStatus.ACCEPTED, DeliverableStatus.CHANGES_REQUESTED, DeliverableStatus.REJECTED], description: "`ACCEPTED`, `CHANGES_REQUESTED` or `REJECTED`. `ACCEPTED` records an acceptance on the customer's behalf and needs `projects.deliverables.accept_on_behalf`." })
    @IsIn([DeliverableStatus.ACCEPTED, DeliverableStatus.CHANGES_REQUESTED, DeliverableStatus.REJECTED])
    decision: DeliverableStatus;

    @ApiProperty({ required: false, description: 'Review comment, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    comment?: string;

    @ApiProperty({ required: false, description: "CRM contact the acceptance is recorded for (UUID), when accepting on the customer's behalf." })
    @IsOptional()
    @IsUUID()
    on_behalf_of_contact_id?: string;
}

// --- Risks ---------------------------------------------------------------------------------

export class CreateRiskDto {
    @ApiProperty({ example: 'Content from the customer arrives late', description: 'Short description of the risk, 1 to 300 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, description: 'Details, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, description: 'Free-text category, such as `schedule` or `budget`, up to 60 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    category?: string;

    @ApiProperty({ required: false, minimum: 1, maximum: 5, description: 'Likelihood from 1 (rare) to 5 (almost certain).' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(5)
    probability?: number;

    @ApiProperty({ required: false, minimum: 1, maximum: 5, description: 'Impact from 1 (minor) to 5 (severe).' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(5)
    impact?: number;

    @ApiProperty({ enum: Severity, required: false, description: '`LOW`, `MEDIUM`, `HIGH` or `CRITICAL`. Calculated from probability × impact when both are known (16+ critical, 10+ high, 5+ medium), overriding the value sent.' })
    @IsOptional()
    @IsEnum(Severity)
    severity?: Severity;

    @ApiProperty({ enum: RiskStatus, required: false, description: '`OPEN`, `MONITORING`, `MITIGATED`, `ACCEPTED`, `RESOLVED` or `CLOSED`. The first move to mitigated, resolved or closed sets `resolved_at`.' })
    @IsOptional()
    @IsEnum(RiskStatus)
    status?: RiskStatus;

    @ApiProperty({ required: false, description: 'Membership ID of the risk owner. They are notified when the risk is created.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: 'How the risk is being reduced, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    mitigation?: string;

    @ApiProperty({ required: false, description: 'What happens if the risk occurs, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    contingency?: string;

    @ApiProperty({ required: false, example: '2026-12-20', description: 'Date by which the mitigation should be in place.' })
    @IsOptional()
    @IsDateString()
    due_date?: string;

    @ApiProperty({ required: false, description: 'Milestone of the same project the risk threatens (UUID).' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;

    @ApiProperty({ required: false, description: 'Related task in the organization (UUID).' })
    @IsOptional()
    @IsUUID()
    task_id?: string;
}
export class UpdateRiskDto extends PartialType(CreateRiskDto) { }

// --- Issues & blockers -----------------------------------------------------------------------

export class CreateIssueDto {
    @ApiProperty({ example: 'Staging server unavailable', description: 'Short description of the problem, 1 to 300 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ enum: ProjectIssueKind, required: false, description: '`ISSUE` (default) or `BLOCKER` (an issue that prevents progress).' })
    @IsOptional()
    @IsEnum(ProjectIssueKind)
    kind?: ProjectIssueKind;

    @ApiProperty({ required: false, description: 'Details, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ enum: Severity, required: false, description: '`LOW`, `MEDIUM`, `HIGH` or `CRITICAL`.' })
    @IsOptional()
    @IsEnum(Severity)
    severity?: Severity;

    @ApiProperty({ enum: ProjectPriority, required: false, description: '`CRITICAL`, `HIGH`, `MEDIUM` or `LOW`.' })
    @IsOptional()
    @IsEnum(ProjectPriority)
    priority?: ProjectPriority;

    @ApiProperty({ enum: ProjectIssueStatus, required: false, description: '`OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED` or `CANCELLED`. Resolved and closed set `resolved_at`; open and in progress clear it.' })
    @IsOptional()
    @IsEnum(ProjectIssueStatus)
    status?: ProjectIssueStatus;

    @ApiProperty({ required: false, description: 'Membership ID of the person resolving the issue. They are notified when the issue is created.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, description: 'Milestone of the same project the issue affects (UUID).' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;

    @ApiProperty({ required: false, description: 'Related task in the organization (UUID).' })
    @IsOptional()
    @IsUUID()
    task_id?: string;

    @ApiProperty({ required: false, example: '2026-12-10', description: 'Date by which the issue should be resolved.' })
    @IsOptional()
    @IsDateString()
    target_resolution?: string;

    @ApiProperty({ required: false, description: 'How the issue was resolved, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    resolution?: string;
}
export class UpdateIssueDto extends PartialType(CreateIssueDto) { }

// --- Decisions -------------------------------------------------------------------------------

export class CreateDecisionDto {
    @ApiProperty({ example: 'Use Next.js for the marketing site', description: 'What was decided, 1 to 300 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, description: 'Context, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, example: '2026-11-28', description: 'Date of the decision (`YYYY-MM-DD` or ISO 8601).' })
    @IsOptional()
    @IsDateString()
    decided_at?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the person who made the decision. Defaults to you on create.' })
    @IsOptional()
    @IsUUID()
    decision_maker_membership_id?: string;

    @ApiProperty({ required: false, description: 'Options that were considered, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    alternatives_considered?: string;

    @ApiProperty({ required: false, description: 'The option chosen, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    selected_option?: string;

    @ApiProperty({ required: false, description: 'Why this option was chosen, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    reason?: string;

    @ApiProperty({ required: false, description: 'Expected consequences, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    consequences?: string;

    @ApiProperty({ required: false, description: 'Milestone of the same project the decision relates to (UUID).' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;
}
export class UpdateDecisionDto extends PartialType(CreateDecisionDto) { }

// --- Dependencies ------------------------------------------------------------------------------

@ApiSchema({ name: 'ProjectCreateDependencyDto' })
export class CreateDependencyDto {
    @ApiProperty({ enum: DependencyItemType, description: 'What the source is: `PROJECT`, `WORKSTREAM`, `MILESTONE`, `DELIVERABLE`, `TASK` or `EXTERNAL`.' })
    @IsEnum(DependencyItemType)
    source_type: DependencyItemType;

    @ApiProperty({ description: 'ID of the source item, or any reference for `EXTERNAL` (up to 200 characters). Not checked for existence.' })
    @IsString()
    @MaxLength(200)
    source_id: string;

    @ApiProperty({ enum: DependencyItemType, description: 'What the target is: `PROJECT`, `WORKSTREAM`, `MILESTONE`, `DELIVERABLE`, `TASK` or `EXTERNAL`.' })
    @IsEnum(DependencyItemType)
    target_type: DependencyItemType;

    @ApiProperty({ description: 'ID of the target item, or any reference for `EXTERNAL` (up to 200 characters). Not checked for existence.' })
    @IsString()
    @MaxLength(200)
    target_id: string;

    @ApiProperty({ enum: DependencyType, required: false, description: 'Scheduling relationship: `FINISH_TO_START`, `START_TO_START`, `FINISH_TO_FINISH`, `START_TO_FINISH`, `BLOCKS` or `RELATED`.' })
    @IsOptional()
    @IsEnum(DependencyType)
    type?: DependencyType;

    @ApiProperty({ enum: DependencyStatus, required: false, description: '`OPEN`, `RESOLVED` or `CANCELLED`. Cancelled dependencies are left off the timelines.' })
    @IsOptional()
    @IsEnum(DependencyStatus)
    status?: DependencyStatus;

    @ApiProperty({ required: false, description: 'Membership ID of the person following up on the dependency.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ required: false, example: '2026-12-12', description: 'Date the dependency is expected to be cleared.' })
    @IsOptional()
    @IsDateString()
    expected_resolution?: string;

    @ApiProperty({ required: false, description: 'Notes, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}
export class UpdateDependencyDto extends PartialType(CreateDependencyDto) { }

// --- Status updates ------------------------------------------------------------------------------

export class CreateStatusUpdateDto {
    @ApiProperty({ example: 'Design approved, development started on schedule.', description: 'Headline summary of the update, 1 to 5000 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    summary: string;

    @ApiProperty({ required: false, example: '2026-12-21', description: 'First day of the reporting period.' })
    @IsOptional()
    @IsDateString()
    period_start?: string;

    @ApiProperty({ required: false, example: '2026-12-27', description: 'Last day of the reporting period.' })
    @IsOptional()
    @IsDateString()
    period_end?: string;

    @ApiProperty({ required: false, description: 'Work completed in the period, up to 10000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    completed_work?: string;

    @ApiProperty({ required: false, description: 'Work in progress, up to 10000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    current_work?: string;

    @ApiProperty({ required: false, description: 'Work planned next, up to 10000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    upcoming_work?: string;

    @ApiProperty({ required: false, description: 'Progress from 0 to 100. Copied onto the project when the update is published.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    progress_percent?: number;

    @ApiProperty({ enum: ProjectHealth, required: false, description: '`HEALTHY`, `AT_RISK`, `BLOCKED`, `CRITICAL` or `UNKNOWN`. Copied onto the project when the update is published.' })
    @IsOptional()
    @IsEnum(ProjectHealth)
    health?: ProjectHealth;

    @ApiProperty({ required: false, description: 'Summary of the main risks, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    risks_summary?: string;

    @ApiProperty({ required: false, description: 'Summary of blockers, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    blockers_summary?: string;

    @ApiProperty({ required: false, description: 'Summary of decisions taken, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    decisions_summary?: string;

    @ApiProperty({ required: false, description: 'What is needed from the customer or stakeholders, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    required_actions?: string;

    @ApiProperty({ required: false, description: 'Share the update with the customer. Needs a project with `CUSTOMER_VISIBLE` visibility.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: '`true` publishes the update now; otherwise it is saved as a draft. Has no effect on an update that is already published.' })
    @IsOptional()
    @IsBoolean()
    publish?: boolean;
}
export class UpdateStatusUpdateDto extends PartialType(CreateStatusUpdateDto) { }

// --- Change requests --------------------------------------------------------------------------------

export class CreateChangeRequestDto {
    @ApiProperty({ example: 'Add a blog section', description: 'What is being requested, 1 to 300 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    title: string;

    @ApiProperty({ required: false, description: 'Details, up to 10000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(10000)
    description?: string;

    @ApiProperty({ enum: ProjectPriority, required: false, description: '`CRITICAL`, `HIGH`, `MEDIUM` or `LOW`.' })
    @IsOptional()
    @IsEnum(ProjectPriority)
    priority?: ProjectPriority;

    @ApiProperty({ enum: ProjectChangeRequestStatus, required: false, description: '`REQUESTED`, `UNDER_REVIEW`, `ESTIMATING`, `AWAITING_APPROVAL`, `SCHEDULED`, `IMPLEMENTED` or `CANCELLED`. `APPROVED` and `REJECTED` are set through the decide endpoint.' })
    @IsOptional()
    @IsIn([
        ProjectChangeRequestStatus.REQUESTED,
        ProjectChangeRequestStatus.UNDER_REVIEW,
        ProjectChangeRequestStatus.ESTIMATING,
        ProjectChangeRequestStatus.AWAITING_APPROVAL,
        ProjectChangeRequestStatus.SCHEDULED,
        ProjectChangeRequestStatus.IMPLEMENTED,
        ProjectChangeRequestStatus.CANCELLED,
    ])
    status?: ProjectChangeRequestStatus;

    @ApiProperty({ required: false, description: 'Effect on project scope, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    scope_impact?: string;

    @ApiProperty({ required: false, description: 'Schedule impact in days (negative to shorten).' })
    @IsOptional()
    @IsInt()
    timeline_impact_days?: number;

    @ApiProperty({ required: false, description: 'Effect on staffing, up to 5000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    resource_impact?: string;

    @ApiProperty({ required: false, description: 'Cost impact in `currency`. Needs `projects.finance.read` or `projects.projects.manage_budgets`.' })
    @IsOptional()
    @IsNumber()
    cost_impact_amount?: number;

    @ApiProperty({ required: false, example: 'EUR', description: 'ISO 4217 currency code of the cost impact.' })
    @IsOptional()
    @Length(3, 3)
    currency?: string;

    @ApiProperty({ required: false, description: 'Show the change request to the customer.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'CRM contact who requested the change (UUID).' })
    @IsOptional()
    @IsUUID()
    requester_contact_id?: string;
}
export class UpdateChangeRequestDto extends PartialType(CreateChangeRequestDto) { }

@ApiSchema({ name: 'ProjectDecideChangeRequestDto' })
export class DecideChangeRequestDto {
    @ApiProperty({ enum: ['APPROVED', 'REJECTED'], description: '`APPROVED` or `REJECTED`.' })
    @IsIn([ProjectChangeRequestStatus.APPROVED, ProjectChangeRequestStatus.REJECTED])
    decision: ProjectChangeRequestStatus;

    @ApiProperty({ required: false, description: 'Reason for the decision, up to 5000 characters. Stored as `rejected_reason` when rejecting.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    reason?: string;
}

// --- Allocations -------------------------------------------------------------------------------------

export class CreateAllocationDto {
    @ApiProperty({ required: false, description: 'Membership ID of the person allocated. Either this or `team_id` is required on create.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;

    @ApiProperty({ required: false, description: 'Team allocated (UUID). Either this or `membership_id` is required on create.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, example: 'Frontend developer', description: 'Role on the project for this allocation, up to 60 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    role_label?: string;

    @ApiProperty({ required: false, description: 'Milestone of the same project the allocation is planned for (UUID).' })
    @IsOptional()
    @IsUUID()
    milestone_id?: string;

    @ApiProperty({ required: false, description: 'Planned hours for the period.' })
    @IsOptional()
    @IsNumber()
    @Min(0)
    planned_hours?: number;

    @ApiProperty({ required: false, description: 'Share of capacity planned, 0 to 200 (over 100 means overtime).' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(200)
    allocation_percent?: number;

    @ApiProperty({ required: false, example: '2026-12-01', description: 'First day of the allocation. Leave empty for open-ended.' })
    @IsOptional()
    @IsDateString()
    start_date?: string;

    @ApiProperty({ required: false, example: '2027-01-31', description: 'Last day of the allocation. Leave empty for open-ended.' })
    @IsOptional()
    @IsDateString()
    end_date?: string;

    @ApiProperty({ required: false, description: 'Notes, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}
export class UpdateAllocationDto extends PartialType(CreateAllocationDto) { }

// --- Zod twins for MCP tools ---------------------------------------------------------------------------

export const CreateMilestoneSchema = z.object({
    project_id: z.string().uuid(),
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    owner_membership_id: z.string().uuid().optional(),
    status: z.nativeEnum(ProjectItemStatus).optional(),
    planned_date: dateString.optional(),
    customer_visible: z.boolean().optional(),
    is_billing_milestone: z.boolean().optional(),
});

export const UpdateMilestoneSchema = CreateMilestoneSchema.partial().extend({ project_id: z.string().uuid(), id: z.string().uuid() });

export const CreateRiskSchema = z.object({
    project_id: z.string().uuid(),
    title: z.string().min(1).max(300),
    description: z.string().max(5000).optional(),
    probability: z.number().int().min(1).max(5).optional(),
    impact: z.number().int().min(1).max(5).optional(),
    severity: z.nativeEnum(Severity).optional(),
    owner_membership_id: z.string().uuid().optional(),
    mitigation: z.string().max(5000).optional(),
    due_date: dateString.optional(),
});

export const CreateIssueSchema = z.object({
    project_id: z.string().uuid(),
    title: z.string().min(1).max(300),
    kind: z.nativeEnum(ProjectIssueKind).optional(),
    description: z.string().max(5000).optional(),
    severity: z.nativeEnum(Severity).optional(),
    priority: z.nativeEnum(ProjectPriority).optional(),
    owner_membership_id: z.string().uuid().optional(),
    target_resolution: dateString.optional(),
});

export const CreateStatusUpdateSchema = z.object({
    project_id: z.string().uuid(),
    summary: z.string().min(1).max(5000),
    completed_work: z.string().max(10000).optional(),
    current_work: z.string().max(10000).optional(),
    upcoming_work: z.string().max(10000).optional(),
    progress_percent: z.number().int().min(0).max(100).optional(),
    health: z.nativeEnum(ProjectHealth).optional(),
    risks_summary: z.string().max(5000).optional(),
    blockers_summary: z.string().max(5000).optional(),
    customer_visible: z.boolean().optional(),
    publish: z.boolean().optional(),
});
