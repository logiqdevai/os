import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { McpRegistry, McpTool } from '@/core/mcp/mcp.registry';
import { ProjectItemsService } from './services/project-items.service';
import { ProjectIdSchema } from './dto/project-governance.schema';
import {
    CreateAllocationSchema,
    CreateChangeRequestSchema,
    CreateDecisionSchema,
    CreateDeliverableSchema,
    CreateDependencySchema,
    CreateIssueSchema,
    CreateMilestoneSchema,
    CreateRiskSchema,
    CreateStatusUpdateSchema,
    CreateWorkstreamSchema,
    DecideChangeRequestSchema,
    ProjectItemIdSchema,
    ReviewDeliverableSchema,
    UpdateAllocationSchema,
    UpdateChangeRequestSchema,
    UpdateDecisionSchema,
    UpdateDeliverableSchema,
    UpdateDependencySchema,
    UpdateIssueSchema,
    UpdateMilestoneSchema,
    UpdateRiskSchema,
    UpdateStatusUpdateSchema,
    UpdateWorkstreamSchema,
} from './dto/project-items.dto';

type ChildKind = Parameters<ProjectItemsService['list']>[2];
const READ = 'projects.projects.read';

/**
 * MCP tools for the child records of one project (05 Projects · Delivery): milestones, workstreams, deliverables, RAID,
 * status updates, change requests and allocations. Same service methods, keys and validation as ProjectItemsController.
 */
@Injectable()
export class ProjectItemsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly items: ProjectItemsService,
    ) { }

    onModuleInit() {
        const module = ModuleKey.PROJECTS;
        type Spec = { name: string; kind: ChildKind; resource_type: string; description: string };
        const list = ({ name, kind, resource_type, description }: Spec): McpTool<typeof ProjectIdSchema> => ({
            module, resource_type, name, description, permission: READ, input: ProjectIdSchema,
            handler: (ctx, a) => this.items.list(ctx, a.project_id, kind),
        });
        const get = ({ name, kind, resource_type, description }: Spec): McpTool<typeof ProjectItemIdSchema> => ({
            module, resource_type, name, description, permission: READ, input: ProjectItemIdSchema,
            handler: (ctx, a) => this.items.get(ctx, a.project_id, kind, a.id),
        });
        const remove = ({ name, kind, resource_type, permission, description }: Spec & { permission: string }): McpTool<typeof ProjectItemIdSchema> => ({
            module, resource_type, name, description, permission, sensitive: true, input: ProjectItemIdSchema,
            handler: (ctx, a) => this.items.remove(ctx, a.project_id, kind, a.id),
        });

        this.registry.registerMany([
            // --- milestones ---
            list({ name: 'projects_project_milestones_list', kind: 'milestones', resource_type: 'project_milestone', description: 'All milestones of one project (not paginated) with owner, counts and overdue flag. For milestones across projects use projects_milestones_list.' }),
            get({ name: 'projects_milestones_get', kind: 'milestones', resource_type: 'project_milestone', description: 'Get one milestone of a project with its workstream and task / deliverable counts.' }),
            {
                module, resource_type: 'project_milestone', name: 'projects_milestones_create', description: 'Add a milestone to a project (optional owner, workstream, planned_date, customer_visible, is_billing_milestone).', permission: 'projects.milestones.manage', input: CreateMilestoneSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'milestones', dto),
            },
            {
                module, resource_type: 'project_milestone', name: 'projects_milestones_update', description: 'Update a milestone (planned_date, status COMPLETED completes it). To complete a billing milestone and notify Billing use projects_milestones_complete.', permission: 'projects.milestones.manage', input: UpdateMilestoneSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'milestones', id, dto),
            },
            {
                module, resource_type: 'project_milestone', name: 'projects_milestones_complete', description: 'Mark a milestone COMPLETED (100%, actual_date today). A billing milestone also tells Billing to prepare its invoice.', permission: 'projects.milestones.manage', input: ProjectItemIdSchema,
                handler: (ctx, a) => this.items.completeMilestone(ctx, a.project_id, a.id),
            },
            remove({ name: 'projects_milestones_delete', kind: 'milestones', resource_type: 'project_milestone', permission: 'projects.milestones.manage', description: 'Move a milestone to the Projects trash (restorable with projects_trash_restore).' }),

            // --- workstreams ---
            list({ name: 'projects_workstreams_list', kind: 'workstreams', resource_type: 'project_workstream', description: 'Non-archived workstreams (parallel tracks such as Design or Frontend) of a project, in sort order.' }),
            get({ name: 'projects_workstreams_get', kind: 'workstreams', resource_type: 'project_workstream', description: 'Get one workstream of a project.' }),
            {
                module, resource_type: 'project_workstream', name: 'projects_workstreams_create', description: 'Add a workstream to a project (optional owner, status, planned_start, planned_end, color).', permission: 'projects.workstreams.manage', input: CreateWorkstreamSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'workstreams', dto),
            },
            {
                module, resource_type: 'project_workstream', name: 'projects_workstreams_update', description: 'Update a workstream, e.g. reschedule it with planned_start / planned_end or change its status.', permission: 'projects.workstreams.manage', input: UpdateWorkstreamSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'workstreams', id, dto),
            },
            remove({ name: 'projects_workstreams_delete', kind: 'workstreams', resource_type: 'project_workstream', permission: 'projects.workstreams.manage', description: 'Move a workstream to the Projects trash (restorable with projects_trash_restore).' }),

            // --- deliverables ---
            list({ name: 'projects_deliverables_list', kind: 'deliverables', resource_type: 'project_deliverable', description: 'Deliverables of a project by due date, with milestone and the five latest review decisions.' }),
            get({ name: 'projects_deliverables_get', kind: 'deliverables', resource_type: 'project_deliverable', description: 'Get one deliverable with its milestone and latest review decisions.' }),
            {
                module, resource_type: 'project_deliverable', name: 'projects_deliverables_create', description: 'Add a deliverable (status PLANNED, IN_PROGRESS, READY_FOR_REVIEW or CANCELLED; customer_visible lets the customer approve it in the portal).', permission: 'projects.deliverables.manage', input: CreateDeliverableSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'deliverables', dto),
            },
            {
                module, resource_type: 'project_deliverable', name: 'projects_deliverables_update', description: 'Update a deliverable. Submitting and review decisions use projects_deliverables_submit and projects_deliverables_review.', permission: 'projects.deliverables.manage', input: UpdateDeliverableSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'deliverables', id, dto),
            },
            {
                module, resource_type: 'project_deliverable', name: 'projects_deliverables_submit', description: 'Submit a deliverable for review (status SUBMITTED). A customer-visible deliverable can then be reviewed in the Customer Portal.', permission: 'projects.deliverables.manage', input: ProjectItemIdSchema,
                handler: (ctx, a) => this.items.submitDeliverable(ctx, a.project_id, a.id),
            },
            {
                module, resource_type: 'project_deliverable', name: 'projects_deliverables_review', description: "Record a review decision: ACCEPTED (on the customer's behalf, needs projects.deliverables.accept_on_behalf), CHANGES_REQUESTED or REJECTED, with an optional comment.", permission: 'projects.deliverables.manage', sensitive: true, input: ReviewDeliverableSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.reviewDeliverable(ctx, project_id, id, dto),
            },
            remove({ name: 'projects_deliverables_delete', kind: 'deliverables', resource_type: 'project_deliverable', permission: 'projects.deliverables.manage', description: 'Move a deliverable to the Projects trash (restorable with projects_trash_restore).' }),

            // --- risks ---
            list({ name: 'projects_risks_list', kind: 'risks', resource_type: 'project_risk', description: 'All risks of one project, newest first. For open risks across projects use projects_raid_list.' }),
            get({ name: 'projects_risks_get', kind: 'risks', resource_type: 'project_risk', description: 'Get one risk of a project.' }),
            {
                module, resource_type: 'project_risk', name: 'projects_risks_create', description: 'Log a project risk (probability and impact 1–5 derive the severity).', permission: 'projects.risks.manage', input: CreateRiskSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'risks', dto),
            },
            {
                module, resource_type: 'project_risk', name: 'projects_risks_update', description: 'Update a risk (status OPEN, MONITORING, MITIGATED, ACCEPTED, RESOLVED, CLOSED; probability / impact recalculate the severity).', permission: 'projects.risks.manage', input: UpdateRiskSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'risks', id, dto),
            },
            remove({ name: 'projects_risks_delete', kind: 'risks', resource_type: 'project_risk', permission: 'projects.risks.manage', description: 'Move a risk to the Projects trash (restorable with projects_trash_restore).' }),

            // --- issues ---
            list({ name: 'projects_issues_list', kind: 'issues', resource_type: 'project_issue', description: 'All issues and blockers (kind BLOCKER) of one project with the linked task.' }),
            get({ name: 'projects_issues_get', kind: 'issues', resource_type: 'project_issue', description: 'Get one issue or blocker of a project.' }),
            {
                module, resource_type: 'project_issue', name: 'projects_issues_create', description: 'Log a project issue or blocker (kind=BLOCKER).', permission: 'projects.issues.manage', input: CreateIssueSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'issues', dto),
            },
            {
                module, resource_type: 'project_issue', name: 'projects_issues_update', description: 'Update an issue (status OPEN, IN_PROGRESS, RESOLVED, CLOSED, CANCELLED; resolution text).', permission: 'projects.issues.manage', input: UpdateIssueSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'issues', id, dto),
            },
            remove({ name: 'projects_issues_delete', kind: 'issues', resource_type: 'project_issue', permission: 'projects.issues.manage', description: 'Move an issue to the Projects trash (restorable with projects_trash_restore).' }),

            // --- decisions ---
            list({ name: 'projects_decisions_list', kind: 'decisions', resource_type: 'project_decision', description: 'Decision log of a project, most recent first.' }),
            get({ name: 'projects_decisions_get', kind: 'decisions', resource_type: 'project_decision', description: 'Get one entry of the project decision log.' }),
            {
                module, resource_type: 'project_decision', name: 'projects_decisions_create', description: 'Record a decision (alternatives, selected option, reason, consequences). The decision maker defaults to you.', permission: 'projects.issues.manage', input: CreateDecisionSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'decisions', dto),
            },
            {
                module, resource_type: 'project_decision', name: 'projects_decisions_update', description: 'Update a decision log entry.', permission: 'projects.issues.manage', input: UpdateDecisionSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'decisions', id, dto),
            },
            remove({ name: 'projects_decisions_delete', kind: 'decisions', resource_type: 'project_decision', permission: 'projects.issues.manage', description: 'Move a decision to the Projects trash (restorable with projects_trash_restore).' }),

            // --- dependencies ---
            list({ name: 'projects_dependencies_list', kind: 'dependencies', resource_type: 'project_dependency', description: 'Dependencies recorded on a project (source → target, type such as FINISH_TO_START, status).' }),
            get({ name: 'projects_dependencies_get', kind: 'dependencies', resource_type: 'project_dependency', description: 'Get one dependency of a project.' }),
            {
                module, resource_type: 'project_dependency', name: 'projects_dependencies_create', description: 'Record that one item depends on another (source_type / target_type PROJECT, WORKSTREAM, MILESTONE, DELIVERABLE, TASK or EXTERNAL; ids are not checked).', permission: 'projects.dependencies.manage', input: CreateDependencySchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'dependencies', dto),
            },
            {
                module, resource_type: 'project_dependency', name: 'projects_dependencies_update', description: 'Update a dependency, e.g. status RESOLVED once it is cleared.', permission: 'projects.dependencies.manage', input: UpdateDependencySchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'dependencies', id, dto),
            },
            remove({ name: 'projects_dependencies_delete', kind: 'dependencies', resource_type: 'project_dependency', permission: 'projects.dependencies.manage', description: 'Delete a dependency permanently (dependencies do not go to the trash).' }),

            // --- status updates ---
            list({ name: 'projects_status_updates_list', kind: 'status-updates', resource_type: 'project_status_update', description: 'Status updates of a project, newest first. Drafts are included only for holders of projects.status_updates.publish.' }),
            get({ name: 'projects_status_updates_get', kind: 'status-updates', resource_type: 'project_status_update', description: 'Get one status update (drafts only for holders of projects.status_updates.publish).' }),
            {
                module, resource_type: 'project_status_update', name: 'projects_status_updates_publish', description: 'Write a project status update (publish=true publishes it and sets the project health/progress; otherwise it is saved as a draft).', permission: 'projects.status_updates.publish', input: CreateStatusUpdateSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'status-updates', dto),
            },
            {
                module, resource_type: 'project_status_update', name: 'projects_status_updates_update', description: 'Edit a status update; publish=true on a draft publishes it.', permission: 'projects.status_updates.publish', input: UpdateStatusUpdateSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'status-updates', id, dto),
            },
            {
                module, resource_type: 'project_status_update', name: 'projects_status_update_drafts_publish', description: 'Publish an existing draft status update (e.g. an AI draft from projects_status_updates_draft after review): the project takes its health and progress and members are notified.', permission: 'projects.status_updates.publish', input: ProjectItemIdSchema,
                handler: (ctx, a) => this.items.publishStatusUpdate(ctx, a.project_id, a.id),
            },
            remove({ name: 'projects_status_updates_delete', kind: 'status-updates', resource_type: 'project_status_update', permission: 'projects.status_updates.publish', description: 'Move a status update to the Projects trash (restorable with projects_trash_restore).' }),

            // --- change requests ---
            list({ name: 'projects_change_requests_list', kind: 'change-requests', resource_type: 'project_change_request', description: 'Change requests of a project (CR-1, CR-2 …), highest number first.' }),
            get({ name: 'projects_change_requests_get', kind: 'change-requests', resource_type: 'project_change_request', description: 'Get one change request of a project.' }),
            {
                module, resource_type: 'project_change_request', name: 'projects_change_requests_create', description: 'Log a change request with its scope, timeline (days), resource and cost impact. cost_impact_amount needs projects.finance.read or projects.projects.manage_budgets.', permission: 'projects.change_requests.manage', input: CreateChangeRequestSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'change-requests', dto),
            },
            {
                module, resource_type: 'project_change_request', name: 'projects_change_requests_update', description: 'Update a change request (status up to SCHEDULED / IMPLEMENTED / CANCELLED). Approve or reject with projects_change_requests_decide.', permission: 'projects.change_requests.manage', input: UpdateChangeRequestSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'change-requests', id, dto),
            },
            {
                module, resource_type: 'project_change_request', name: 'projects_change_requests_decide', description: 'Approve or reject a change request (decision APPROVED or REJECTED; reason is stored when rejecting). Notifies the requester.', permission: 'projects.change_requests.approve', sensitive: true, input: DecideChangeRequestSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.decideChangeRequest(ctx, project_id, id, dto),
            },
            remove({ name: 'projects_change_requests_delete', kind: 'change-requests', resource_type: 'project_change_request', permission: 'projects.change_requests.manage', description: 'Move a change request to the Projects trash (restorable with projects_trash_restore; the number stays reserved).' }),

            // --- allocations ---
            list({ name: 'projects_allocations_list', kind: 'allocations', resource_type: 'project_allocation', description: 'Planned resource allocations of a project (person or team, percent / hours, dates, milestone).' }),
            get({ name: 'projects_allocations_get', kind: 'allocations', resource_type: 'project_allocation', description: 'Get one allocation of a project.' }),
            {
                module, resource_type: 'project_allocation', name: 'projects_allocations_create', description: 'Plan capacity on a project: membership_id or team_id (one is required), allocation_percent 0–200 and/or planned_hours, optional dates and milestone.', permission: 'projects.members.manage', input: CreateAllocationSchema,
                handler: (ctx, { project_id, ...dto }) => this.items.create(ctx, project_id, 'allocations', dto),
            },
            {
                module, resource_type: 'project_allocation', name: 'projects_allocations_update', description: 'Update an allocation.', permission: 'projects.members.manage', input: UpdateAllocationSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.items.update(ctx, project_id, 'allocations', id, dto),
            },
            remove({ name: 'projects_allocations_delete', kind: 'allocations', resource_type: 'project_allocation', permission: 'projects.members.manage', description: 'Delete an allocation permanently (allocations do not go to the trash).' }),
        ]);
    }
}
