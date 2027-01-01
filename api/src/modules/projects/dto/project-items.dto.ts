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

// --- Zod twins for MCP tools (same fields and limits as the DTO classes above; project_id / id are the path params) ----

const uuid = z.string().uuid();
const projectIdField = uuid.describe('ID of the project (UUID).');
const itemIdField = uuid.describe('ID of the record (UUID). It must belong to the project.');
/** Project id + record id: get, delete and action tools of one child record. */
export const ProjectItemIdSchema = z.object({ project_id: projectIdField, id: itemIdField });
/** Update input: the partial create body plus the path params. */
const updateOf = <T extends z.ZodRawShape>(create: z.ZodObject<T>) => create.partial().extend({ project_id: projectIdField, id: itemIdField });

export const CreateMilestoneSchema = z.object({
    project_id: projectIdField,
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    owner_membership_id: uuid.optional().describe('Membership ID of the milestone owner.'),
    workstream_id: uuid.optional().describe('Workstream of the same project (UUID).'),
    status: z.nativeEnum(ProjectItemStatus).optional().describe('PLANNED, IN_PROGRESS, AT_RISK, COMPLETED or CANCELLED. COMPLETED sets completed_at, 100% progress and actual_date.'),
    planned_date: dateString.optional(),
    actual_date: dateString.optional().describe('Date actually reached. Defaults to today when completed.'),
    progress_percent: z.number().int().min(0).max(100).optional(),
    customer_visible: z.boolean().optional().describe('Show the milestone in the Customer Portal.'),
    is_billing_milestone: z.boolean().optional().describe('Completing it triggers invoicing in Billing.'),
    notes: z.string().max(5000).optional(),
    sort_order: z.number().int().optional(),
});
export const UpdateMilestoneSchema = updateOf(CreateMilestoneSchema);

export const CreateWorkstreamSchema = z.object({
    project_id: projectIdField,
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    owner_membership_id: uuid.optional().describe('Membership ID of the workstream lead.'),
    status: z.nativeEnum(ProjectItemStatus).optional().describe('PLANNED, IN_PROGRESS, AT_RISK, COMPLETED or CANCELLED.'),
    planned_start: dateString.optional(),
    planned_end: dateString.optional(),
    color: z.string().max(20).optional().describe('Color token of the timeline bar.'),
});
export const UpdateWorkstreamSchema = updateOf(CreateWorkstreamSchema);

export const CreateDeliverableSchema = z.object({
    project_id: projectIdField,
    name: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    milestone_id: uuid.optional().describe('Milestone of the same project (UUID).'),
    workstream_id: uuid.optional().describe('Workstream of the same project (UUID).'),
    owner_membership_id: uuid.optional().describe('Membership ID of the person responsible.'),
    status: z.enum([DeliverableStatus.PLANNED, DeliverableStatus.IN_PROGRESS, DeliverableStatus.READY_FOR_REVIEW, DeliverableStatus.CANCELLED]).optional().describe('PLANNED, IN_PROGRESS, READY_FOR_REVIEW or CANCELLED. Submission and review decisions have their own tools.'),
    due_date: dateString.optional(),
    customer_visible: z.boolean().optional().describe('Show it in the Customer Portal, where the customer can review and approve it.'),
    approval_mode: z.nativeEnum(DeliverableApprovalMode).optional().describe('Customer approval: ANY_ONE or ALL approvers.'),
    document_ids: z.array(uuid).optional().describe('IDs of the documents that make up the deliverable.'),
});
export const UpdateDeliverableSchema = updateOf(CreateDeliverableSchema);

export const ReviewDeliverableSchema = ProjectItemIdSchema.extend({
    decision: z.enum([DeliverableStatus.ACCEPTED, DeliverableStatus.CHANGES_REQUESTED, DeliverableStatus.REJECTED]).describe("ACCEPTED, CHANGES_REQUESTED or REJECTED. ACCEPTED records an acceptance on the customer's behalf and needs projects.deliverables.accept_on_behalf."),
    comment: z.string().max(5000).optional(),
    on_behalf_of_contact_id: uuid.optional().describe("CRM contact the acceptance is recorded for, when accepting on the customer's behalf."),
});

export const CreateRiskSchema = z.object({
    project_id: projectIdField,
    title: z.string().min(1).max(300),
    description: z.string().max(5000).optional(),
    category: z.string().max(60).optional().describe('Free-text category, such as schedule or budget.'),
    probability: z.number().int().min(1).max(5).optional().describe('1 (rare) to 5 (almost certain).'),
    impact: z.number().int().min(1).max(5).optional().describe('1 (minor) to 5 (severe).'),
    severity: z.nativeEnum(Severity).optional().describe('Calculated from probability x impact when both are known, overriding this value.'),
    status: z.nativeEnum(RiskStatus).optional().describe('OPEN, MONITORING, MITIGATED, ACCEPTED, RESOLVED or CLOSED.'),
    owner_membership_id: uuid.optional(),
    mitigation: z.string().max(5000).optional(),
    contingency: z.string().max(5000).optional(),
    due_date: dateString.optional().describe('Date by which the mitigation should be in place.'),
    milestone_id: uuid.optional().describe('Milestone of the same project the risk threatens (UUID).'),
    task_id: uuid.optional().describe('Related task (UUID).'),
});
export const UpdateRiskSchema = updateOf(CreateRiskSchema);

export const CreateIssueSchema = z.object({
    project_id: projectIdField,
    title: z.string().min(1).max(300),
    kind: z.nativeEnum(ProjectIssueKind).optional().describe('ISSUE (default) or BLOCKER.'),
    description: z.string().max(5000).optional(),
    severity: z.nativeEnum(Severity).optional(),
    priority: z.nativeEnum(ProjectPriority).optional(),
    status: z.nativeEnum(ProjectIssueStatus).optional().describe('OPEN, IN_PROGRESS, RESOLVED, CLOSED or CANCELLED.'),
    owner_membership_id: uuid.optional(),
    milestone_id: uuid.optional().describe('Milestone of the same project (UUID).'),
    task_id: uuid.optional().describe('Related task (UUID).'),
    target_resolution: dateString.optional(),
    resolution: z.string().max(5000).optional().describe('How the issue was resolved.'),
});
export const UpdateIssueSchema = updateOf(CreateIssueSchema);

export const CreateDecisionSchema = z.object({
    project_id: projectIdField,
    title: z.string().min(1).max(300),
    description: z.string().max(5000).optional(),
    decided_at: dateString.optional(),
    decision_maker_membership_id: uuid.optional().describe('Defaults to you on create.'),
    alternatives_considered: z.string().max(5000).optional(),
    selected_option: z.string().max(2000).optional(),
    reason: z.string().max(5000).optional(),
    consequences: z.string().max(5000).optional(),
    milestone_id: uuid.optional().describe('Milestone of the same project (UUID).'),
});
export const UpdateDecisionSchema = updateOf(CreateDecisionSchema);

export const CreateDependencySchema = z.object({
    project_id: projectIdField,
    source_type: z.nativeEnum(DependencyItemType).describe('PROJECT, WORKSTREAM, MILESTONE, DELIVERABLE, TASK or EXTERNAL.'),
    source_id: z.string().max(200).describe('ID of the source item, or any reference for EXTERNAL. Not checked.'),
    target_type: z.nativeEnum(DependencyItemType).describe('PROJECT, WORKSTREAM, MILESTONE, DELIVERABLE, TASK or EXTERNAL.'),
    target_id: z.string().max(200).describe('ID of the target item, or any reference for EXTERNAL. Not checked.'),
    type: z.nativeEnum(DependencyType).optional().describe('FINISH_TO_START, START_TO_START, FINISH_TO_FINISH, START_TO_FINISH, BLOCKS or RELATED.'),
    status: z.nativeEnum(DependencyStatus).optional().describe('OPEN, RESOLVED or CANCELLED.'),
    owner_membership_id: uuid.optional(),
    expected_resolution: dateString.optional(),
    notes: z.string().max(2000).optional(),
});
export const UpdateDependencySchema = updateOf(CreateDependencySchema);

export const CreateStatusUpdateSchema = z.object({
    project_id: projectIdField,
    summary: z.string().min(1).max(5000),
    period_start: dateString.optional(),
    period_end: dateString.optional(),
    completed_work: z.string().max(10000).optional(),
    current_work: z.string().max(10000).optional(),
    upcoming_work: z.string().max(10000).optional(),
    progress_percent: z.number().int().min(0).max(100).optional().describe('Copied onto the project when published.'),
    health: z.nativeEnum(ProjectHealth).optional().describe('Copied onto the project when published.'),
    risks_summary: z.string().max(5000).optional(),
    blockers_summary: z.string().max(5000).optional(),
    decisions_summary: z.string().max(5000).optional(),
    required_actions: z.string().max(5000).optional(),
    customer_visible: z.boolean().optional().describe('Share with the customer; needs a CUSTOMER_VISIBLE project.'),
    publish: z.boolean().optional().describe('true publishes now; otherwise saved as a draft.'),
});
export const UpdateStatusUpdateSchema = updateOf(CreateStatusUpdateSchema);

export const CreateChangeRequestSchema = z.object({
    project_id: projectIdField,
    title: z.string().min(1).max(300),
    description: z.string().max(10000).optional(),
    priority: z.nativeEnum(ProjectPriority).optional(),
    status: z.enum([
        ProjectChangeRequestStatus.REQUESTED,
        ProjectChangeRequestStatus.UNDER_REVIEW,
        ProjectChangeRequestStatus.ESTIMATING,
        ProjectChangeRequestStatus.AWAITING_APPROVAL,
        ProjectChangeRequestStatus.SCHEDULED,
        ProjectChangeRequestStatus.IMPLEMENTED,
        ProjectChangeRequestStatus.CANCELLED,
    ]).optional().describe('APPROVED and REJECTED are set with projects_change_requests_decide.'),
    scope_impact: z.string().max(5000).optional(),
    timeline_impact_days: z.number().int().optional().describe('Schedule impact in days (negative to shorten).'),
    resource_impact: z.string().max(5000).optional(),
    cost_impact_amount: z.number().optional().describe('Needs projects.finance.read or projects.projects.manage_budgets.'),
    currency: z.string().length(3).optional(),
    customer_visible: z.boolean().optional(),
    requester_contact_id: uuid.optional().describe('CRM contact who requested the change (UUID).'),
});
export const UpdateChangeRequestSchema = updateOf(CreateChangeRequestSchema);

export const DecideChangeRequestSchema = ProjectItemIdSchema.extend({
    decision: z.enum([ProjectChangeRequestStatus.APPROVED, ProjectChangeRequestStatus.REJECTED]),
    reason: z.string().max(5000).optional().describe('Stored as rejected_reason when rejecting.'),
});

export const CreateAllocationSchema = z.object({
    project_id: projectIdField,
    membership_id: uuid.optional().describe('Person allocated. Either this or team_id is required on create.'),
    team_id: uuid.optional().describe('Team allocated. Either this or membership_id is required on create.'),
    role_label: z.string().max(60).optional(),
    milestone_id: uuid.optional().describe('Milestone of the same project (UUID).'),
    planned_hours: z.number().min(0).optional(),
    allocation_percent: z.number().int().min(0).max(200).optional().describe('0 to 200 (over 100 means overtime).'),
    start_date: dateString.optional(),
    end_date: dateString.optional(),
    notes: z.string().max(2000).optional(),
});
export const UpdateAllocationSchema = updateOf(CreateAllocationSchema);
