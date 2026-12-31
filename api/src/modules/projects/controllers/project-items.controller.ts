import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ProjectItemsService } from '../services/project-items.service';
import {
    CreateAllocationDto,
    CreateChangeRequestDto,
    CreateDecisionDto,
    CreateDeliverableDto,
    CreateDependencyDto,
    CreateIssueDto,
    CreateMilestoneDto,
    CreateRiskDto,
    CreateStatusUpdateDto,
    CreateWorkstreamDto,
    DecideChangeRequestDto,
    ReviewDeliverableDto,
    UpdateAllocationDto,
    UpdateChangeRequestDto,
    UpdateDecisionDto,
    UpdateDeliverableDto,
    UpdateDependencyDto,
    UpdateIssueDto,
    UpdateMilestoneDto,
    UpdateRiskDto,
    UpdateStatusUpdateDto,
    UpdateWorkstreamDto,
} from '../dto/project-items.dto';

/**
 * 05 Projects — child records of one project. Reads need projects.projects.read; writes need the child's own key.
 * The project id is checked against the caller's scope for that key (404 when out of scope).
 */
@ApiTags('Projects · Delivery')
@ApiBearerAuth()
@Controller('projects/:projectId')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectItemsController {
    constructor(private readonly items: ProjectItemsService) { }

    // --- milestones ---

    @Get('milestones')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List milestones of a project',
        description: 'Returns all milestones of the project (not paginated), ordered by planned date with undated milestones last. Each milestone includes its workstream, task and deliverable counts, the resolved `owner` and a computed `overdue` flag (planned date in the past while the status is `PLANNED`, `IN_PROGRESS` or `AT_RISK`).',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listMilestones(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'milestones');
    }

    @Get('milestones/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a milestone',
        description: 'Returns one milestone with its workstream and task and deliverable counts. Returns `404` `project_milestone_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the milestone (UUID). It must belong to the project in the path.' })
    getMilestone(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'milestones', id);
    }

    @Post('milestones')
    @RequirePermission('projects.milestones.manage')
    @ApiOperation({
        summary: 'Create a milestone',
        description: [
            'Adds a milestone to the project, optionally assigned to an owner and a workstream of the same project. Mark it `is_billing_milestone` when completing it should trigger invoicing, and `customer_visible` to show it in the Customer Portal.',
            '',
            'Creating a milestone with status `COMPLETED` sets `completed_at`, progress to 100% and `actual_date` (today unless given). An owner outside the organization or a workstream from another project returns `400` `reference_not_found`.',
            '',
            'Records an audit event and emits `projects.milestone.created`, which notifies the owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createMilestone(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateMilestoneDto) {
        return this.items.create(ctx, projectId, 'milestones', { ...dto });
    }

    @Patch('milestones/:id')
    @RequirePermission('projects.milestones.manage')
    @ApiOperation({
        summary: 'Update a milestone',
        description: [
            'Updates the fields you send. Moving the status to `COMPLETED` sets `completed_at`, progress to 100% and `actual_date` (today unless given); moving it away from `COMPLETED` clears `completed_at`. To complete a billing milestone and notify Billing, prefer `POST .../milestones/{id}/complete`.',
            '',
            'Records an audit event with before and after values and emits `projects.milestone.status_changed` when the status changes, otherwise `projects.milestone.updated`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the milestone (UUID). It must belong to the project in the path.' })
    updateMilestone(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMilestoneDto) {
        return this.items.update(ctx, projectId, 'milestones', id, { ...dto });
    }

    @Delete('milestones/:id')
    @RequirePermission('projects.milestones.manage')
    @ApiOperation({
        summary: 'Delete a milestone',
        description: 'Moves the milestone to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_milestone_not_found` when the milestone is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the milestone (UUID). It must belong to the project in the path.' })
    removeMilestone(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'milestones', id);
    }

    // --- workstreams ---

    @Get('workstreams')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List workstreams of a project',
        description: 'Returns the non-archived workstreams of the project (not paginated), in their sort order. Workstreams group milestones, deliverables and tasks into parallel tracks such as Design or Frontend. Each row includes the resolved `owner`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listWorkstreams(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'workstreams');
    }

    @Get('workstreams/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a workstream',
        description: 'Returns one workstream of the project. Returns `404` `project_workstream_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the workstream (UUID). It must belong to the project in the path.' })
    getWorkstream(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'workstreams', id);
    }

    @Post('workstreams')
    @RequirePermission('projects.workstreams.manage')
    @ApiOperation({
        summary: 'Create a workstream',
        description: [
            'Adds a workstream (a parallel track of work) to the project, with optional owner, status, planned start and end dates and a color for the timeline. An owner outside the organization returns `400` `reference_not_found`.',
            '',
            'Records an audit event and emits `projects.workstream.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createWorkstream(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateWorkstreamDto) {
        return this.items.create(ctx, projectId, 'workstreams', { ...dto });
    }

    @Patch('workstreams/:id')
    @RequirePermission('projects.workstreams.manage')
    @ApiOperation({
        summary: 'Update a workstream',
        description: 'Updates the fields you send, for example to reschedule the workstream on the timeline by changing `planned_start` and `planned_end`. Records an audit event and emits `projects.workstream.status_changed` when the status changes, otherwise `projects.workstream.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the workstream (UUID). It must belong to the project in the path.' })
    updateWorkstream(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateWorkstreamDto) {
        return this.items.update(ctx, projectId, 'workstreams', id, { ...dto });
    }

    @Delete('workstreams/:id')
    @RequirePermission('projects.workstreams.manage')
    @ApiOperation({
        summary: 'Delete a workstream',
        description: 'Moves the workstream to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_workstream_not_found` when the workstream is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the workstream (UUID). It must belong to the project in the path.' })
    removeWorkstream(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'workstreams', id);
    }

    // --- deliverables ---

    @Get('deliverables')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List deliverables of a project',
        description: 'Returns all deliverables of the project (not paginated), ordered by due date with undated ones last. Each deliverable includes its milestone, its five most recent review decisions with the reviewer, and the resolved `owner`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listDeliverables(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'deliverables');
    }

    @Get('deliverables/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a deliverable',
        description: 'Returns one deliverable with its milestone and its five most recent review decisions. Returns `404` `project_deliverable_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID). It must belong to the project in the path.' })
    getDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'deliverables', id);
    }

    @Post('deliverables')
    @RequirePermission('projects.deliverables.manage')
    @ApiOperation({
        summary: 'Create a deliverable',
        description: [
            'Adds a tangible output to the project, such as a design file or a release, optionally linked to a milestone, a workstream and documents (`document_ids`). With `customer_visible: true` the customer sees it in the Customer Portal and can approve it; `approval_mode` sets whether one or all customer approvers must accept.',
            '',
            'Only `PLANNED`, `IN_PROGRESS`, `READY_FOR_REVIEW` and `CANCELLED` can be set directly; submission and review decisions have their own endpoints. A milestone or workstream from another project returns `400` `reference_not_found`.',
            '',
            'Records an audit event and emits `projects.deliverable.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateDeliverableDto) {
        return this.items.create(ctx, projectId, 'deliverables', { ...dto });
    }

    @Patch('deliverables/:id')
    @RequirePermission('projects.deliverables.manage')
    @ApiOperation({
        summary: 'Update a deliverable',
        description: 'Updates the fields you send. As on create, `status` accepts only `PLANNED`, `IN_PROGRESS`, `READY_FOR_REVIEW` and `CANCELLED`. Records an audit event and emits `projects.deliverable.status_changed` when the status changes, otherwise `projects.deliverable.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID). It must belong to the project in the path.' })
    updateDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDeliverableDto) {
        return this.items.update(ctx, projectId, 'deliverables', id, { ...dto });
    }

    @Delete('deliverables/:id')
    @RequirePermission('projects.deliverables.manage')
    @ApiOperation({
        summary: 'Delete a deliverable',
        description: 'Moves the deliverable to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_deliverable_not_found` when the deliverable is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID). It must belong to the project in the path.' })
    removeDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'deliverables', id);
    }

    // --- risks ---

    @Get('risks')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List risks of a project',
        description: 'Returns all risks of the project (not paginated), newest first, each with the resolved `owner`. For open risks across projects use `GET /projects/raid?kind=risks`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listRisks(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'risks');
    }

    @Get('risks/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a risk',
        description: 'Returns one risk of the project. Returns `404` `project_risk_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the risk (UUID). It must belong to the project in the path.' })
    getRisk(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'risks', id);
    }

    @Post('risks')
    @RequirePermission('projects.risks.manage')
    @ApiOperation({
        summary: 'Create a risk',
        description: [
            'Adds a risk to the project register, with probability and impact scores (1 to 5), mitigation and contingency plans, an owner and optional links to a milestone or task.',
            '',
            'When both `probability` and `impact` are known, `severity` is calculated from their product and overrides any value you send: 16 or more is `CRITICAL`, 10 or more `HIGH`, 5 or more `MEDIUM`, otherwise `LOW`. Creating a risk as `MITIGATED`, `RESOLVED` or `CLOSED` sets `resolved_at`.',
            '',
            'Records an audit event and emits `projects.risk.created`, which notifies the owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createRisk(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateRiskDto) {
        return this.items.create(ctx, projectId, 'risks', { ...dto });
    }

    @Patch('risks/:id')
    @RequirePermission('projects.risks.manage')
    @ApiOperation({
        summary: 'Update a risk',
        description: [
            'Updates the fields you send. Changing `probability` or `impact` recalculates `severity` from the stored and new scores. The first move to `MITIGATED`, `RESOLVED` or `CLOSED` sets `resolved_at`.',
            '',
            'Records an audit event and emits `projects.risk.status_changed` when the status changes, otherwise `projects.risk.updated`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the risk (UUID). It must belong to the project in the path.' })
    updateRisk(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRiskDto) {
        return this.items.update(ctx, projectId, 'risks', id, { ...dto });
    }

    @Delete('risks/:id')
    @RequirePermission('projects.risks.manage')
    @ApiOperation({
        summary: 'Delete a risk',
        description: 'Moves the risk to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_risk_not_found` when the risk is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the risk (UUID). It must belong to the project in the path.' })
    removeRisk(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'risks', id);
    }

    // --- issues ---

    @Get('issues')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List issues of a project',
        description: 'Returns all issues and blockers of the project (not paginated), most recently identified first. Each includes the linked task and the resolved `owner`. A blocker is an issue with `kind: BLOCKER`; open blockers count towards the project summary and portfolio.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listIssues(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'issues');
    }

    @Get('issues/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get an issue',
        description: 'Returns one issue or blocker with its linked task. Returns `404` `project_issue_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the issue (UUID). It must belong to the project in the path.' })
    getIssue(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'issues', id);
    }

    @Post('issues')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Create an issue',
        description: [
            'Logs a delivery problem on the project. Set `kind: BLOCKER` for an issue that prevents progress (default `ISSUE`). You can link it to a milestone and a task and set an owner, severity, priority and a target resolution date.',
            '',
            'Creating it as `RESOLVED` or `CLOSED` sets `resolved_at`. A task, milestone or owner that does not belong to the organization (or the milestone to this project) returns `400` `reference_not_found`. Records an audit event and emits `projects.issue.created`, which notifies the owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createIssue(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateIssueDto) {
        return this.items.create(ctx, projectId, 'issues', { ...dto });
    }

    @Patch('issues/:id')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Update an issue',
        description: 'Updates the fields you send. Moving to `RESOLVED` or `CLOSED` sets `resolved_at` (once); moving back to `OPEN` or `IN_PROGRESS` clears it. Records an audit event and emits `projects.issue.status_changed` when the status changes, otherwise `projects.issue.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the issue (UUID). It must belong to the project in the path.' })
    updateIssue(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIssueDto) {
        return this.items.update(ctx, projectId, 'issues', id, { ...dto });
    }

    @Delete('issues/:id')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Delete an issue',
        description: 'Moves the issue to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_issue_not_found` when the issue is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the issue (UUID). It must belong to the project in the path.' })
    removeIssue(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'issues', id);
    }

    // --- decisions ---

    @Get('decisions')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List decisions of a project',
        description: 'Returns the project decision log (not paginated), most recent decision first. Each decision includes the resolved decision maker as `owner`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listDecisions(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'decisions');
    }

    @Get('decisions/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a decision',
        description: 'Returns one entry of the project decision log. Returns `404` `project_decision_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the decision (UUID). It must belong to the project in the path.' })
    getDecision(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'decisions', id);
    }

    @Post('decisions')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Record a decision',
        description: [
            'Adds an entry to the project decision log: what was decided, the alternatives considered, the selected option, the reason and the consequences. The decision maker defaults to you when `decision_maker_membership_id` is omitted.',
            '',
            'Records an audit event and emits `projects.decision.created`. Decisions in a reporting period are included in AI-drafted status updates.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createDecision(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateDecisionDto) {
        return this.items.create(ctx, projectId, 'decisions', { ...dto });
    }

    @Patch('decisions/:id')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Update a decision',
        description: 'Updates the fields you send. Sending `decided_at: null` leaves the stored date unchanged. Records an audit event and emits `projects.decision.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the decision (UUID). It must belong to the project in the path.' })
    updateDecision(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDecisionDto) {
        return this.items.update(ctx, projectId, 'decisions', id, { ...dto });
    }

    @Delete('decisions/:id')
    @RequirePermission('projects.issues.manage')
    @ApiOperation({
        summary: 'Delete a decision',
        description: 'Moves the decision to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_decision_not_found` when the decision is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the decision (UUID). It must belong to the project in the path.' })
    removeDecision(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'decisions', id);
    }

    // --- dependencies ---

    @Get('dependencies')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List dependencies of a project',
        description: 'Returns all dependencies recorded on the project (not paginated), newest first, each with the resolved `owner`. A dependency links a source item to a target item (project, workstream, milestone, deliverable, task or something external) with a scheduling type such as `FINISH_TO_START`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listDependencys(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'dependencies');
    }

    @Get('dependencies/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a dependency',
        description: 'Returns one dependency of the project. Returns `404` `project_dependency_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the dependency (UUID). It must belong to the project in the path.' })
    getDependency(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'dependencies', id);
    }

    @Post('dependencies')
    @RequirePermission('projects.dependencies.manage')
    @ApiOperation({
        summary: 'Create a dependency',
        description: [
            'Records that one item depends on another. `source_type` and `target_type` say what each side is (`PROJECT`, `WORKSTREAM`, `MILESTONE`, `DELIVERABLE`, `TASK` or `EXTERNAL`) and `source_id` and `target_id` identify them; the IDs are stored as given and are not checked, so an external dependency can use any reference. `type` sets the scheduling relationship and `status` tracks whether it is still open.',
            '',
            'Dependencies that are not cancelled appear on the project and portfolio timelines. Records an audit event and emits `projects.dependency.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createDependency(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateDependencyDto) {
        return this.items.create(ctx, projectId, 'dependencies', { ...dto });
    }

    @Patch('dependencies/:id')
    @RequirePermission('projects.dependencies.manage')
    @ApiOperation({
        summary: 'Update a dependency',
        description: 'Updates the fields you send, for example `status: RESOLVED` once the dependency is cleared. Records an audit event and emits `projects.dependency.status_changed` when the status changes, otherwise `projects.dependency.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the dependency (UUID). It must belong to the project in the path.' })
    updateDependency(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDependencyDto) {
        return this.items.update(ctx, projectId, 'dependencies', id, { ...dto });
    }

    @Delete('dependencies/:id')
    @RequirePermission('projects.dependencies.manage')
    @ApiOperation({
        summary: 'Delete a dependency',
        description: 'Permanently deletes the dependency; dependencies are links between records and do not go to the trash. Records an audit event, emits `projects.dependency.deleted` and returns `{ success: true }`. Returns `404` `project_dependency_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the dependency (UUID). It must belong to the project in the path.' })
    removeDependency(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'dependencies', id);
    }

    // --- status updates ---

    @Get('status-updates')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List status updates of a project',
        description: [
            'Returns the status updates of the project (not paginated), newest first, each with its comment count and the resolved author as `owner`.',
            '',
            'Unpublished drafts, including AI drafts, are returned only to callers who hold `projects.status_updates.publish`; everyone else sees published updates only.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listStatusUpdates(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'status-updates');
    }

    @Get('status-updates/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a status update',
        description: 'Returns one status update with its comment count. Returns `404` `project_status_update_not_found` when it is not in this project, or when it is an unpublished draft and the caller does not hold `projects.status_updates.publish` (the same rule as the list).',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the status update (UUID). It must belong to the project in the path.' })
    getStatusUpdate(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'status-updates', id);
    }

    @Post('status-updates')
    @RequirePermission('projects.status_updates.publish')
    @ApiOperation({
        summary: 'Create a status update',
        description: [
            'Writes a status report for the project: a `summary`, completed, current and upcoming work, risks, blockers, decisions, required actions, and optionally the reporting period, `health` and `progress_percent`. You are recorded as the author.',
            '',
            'The update is saved as a draft unless you send `publish: true`. Publishing copies its `health` and `progress_percent` (when set) onto the project, records an audit event, notifies every active project member except the author (in-app notification, status change category) and emits `projects.status_update.published`.',
            '',
            '`customer_visible: true` shares the update with the customer and needs a customer-visible project, otherwise `400` `project_not_customer_visible`. Emits `projects.status_update.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createStatusUpdate(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateStatusUpdateDto) {
        return this.items.create(ctx, projectId, 'status-updates', { ...dto });
    }

    @Patch('status-updates/:id')
    @RequirePermission('projects.status_updates.publish')
    @ApiOperation({
        summary: 'Update a status update',
        description: [
            'Updates the fields you send. Sending `publish: true` on a draft publishes it, with the same effects as `POST .../status-updates/{id}/publish`; it has no effect on an update that is already published. `customer_visible: true` needs a customer-visible project (`400` `project_not_customer_visible`).',
            '',
            'Records an audit event and emits `projects.status_update.updated`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the status update (UUID). It must belong to the project in the path.' })
    updateStatusUpdate(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusUpdateDto) {
        return this.items.update(ctx, projectId, 'status-updates', id, { ...dto });
    }

    @Delete('status-updates/:id')
    @RequirePermission('projects.status_updates.publish')
    @ApiOperation({
        summary: 'Delete a status update',
        description: 'Moves the status update to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_status_update_not_found` when the status update is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the status update (UUID). It must belong to the project in the path.' })
    removeStatusUpdate(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'status-updates', id);
    }

    // --- change requests ---

    @Get('change-requests')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List change requests of a project',
        description: 'Returns the change requests of the project (not paginated), highest number first, each with the resolved requester as `owner`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listChangeRequests(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'change-requests');
    }

    @Get('change-requests/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a change request',
        description: 'Returns one change request of the project. Returns `404` `project_change_request_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the change request (UUID). It must belong to the project in the path.' })
    getChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'change-requests', id);
    }

    @Post('change-requests')
    @RequirePermission('projects.change_requests.manage')
    @ApiOperation({
        summary: 'Create a change request',
        description: [
            'Logs a requested change to the project scope, with its impact on scope, timeline (`timeline_impact_days`), resources and cost. You are recorded as the requester; `requester_contact_id` can name the customer contact who asked for it.',
            '',
            'Change requests are numbered per project in sequence (shown as CR-1, CR-2 and so on); numbers are never reused, even for requests in the trash. `APPROVED` and `REJECTED` cannot be set here: use `POST .../change-requests/{id}/decide`.',
            '',
            'Sending `cost_impact_amount` needs `projects.finance.read` or `projects.projects.manage_budgets` (`403` `permission_denied`). Records an audit event and emits `projects.change_request.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateChangeRequestDto) {
        return this.items.create(ctx, projectId, 'change-requests', { ...dto });
    }

    @Patch('change-requests/:id')
    @RequirePermission('projects.change_requests.manage')
    @ApiOperation({
        summary: 'Update a change request',
        description: [
            'Updates the fields you send. The status can move through `REQUESTED`, `UNDER_REVIEW`, `ESTIMATING`, `AWAITING_APPROVAL`, `SCHEDULED`, `IMPLEMENTED` and `CANCELLED`; the first move to `IMPLEMENTED` sets `implemented_at`. `cost_impact_amount` needs `projects.finance.read` or `projects.projects.manage_budgets`.',
            '',
            'Records an audit event and emits `projects.change_request.status_changed` when the status changes, otherwise `projects.change_request.updated`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the change request (UUID). It must belong to the project in the path.' })
    updateChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChangeRequestDto) {
        return this.items.update(ctx, projectId, 'change-requests', id, { ...dto });
    }

    @Delete('change-requests/:id')
    @RequirePermission('projects.change_requests.manage')
    @ApiOperation({
        summary: 'Delete a change request',
        description: 'Moves the change request to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`. Returns `404` `project_change_request_not_found` when the change request is not in this project. The number stays reserved.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the change request (UUID). It must belong to the project in the path.' })
    removeChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'change-requests', id);
    }

    // --- allocations ---

    @Get('allocations')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List allocations of a project',
        description: 'Returns the planned resource allocations of the project (not paginated), ordered by start date. Each includes the person or team, the milestone it is planned for and the resolved person as `owner`. Allocations feed the cross-project workload view.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listAllocations(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
        return this.items.list(ctx, projectId, 'allocations');
    }

    @Get('allocations/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get an allocation',
        description: 'Returns one allocation with its person, team and milestone. Returns `404` `project_allocation_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the allocation (UUID). It must belong to the project in the path.' })
    getAllocation(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.get(ctx, projectId, 'allocations', id);
    }

    @Post('allocations')
    @RequirePermission('projects.members.manage')
    @ApiOperation({
        summary: 'Create an allocation',
        description: [
            'Plans capacity for the project: a person (`membership_id`) or a team (`team_id`), an `allocation_percent` (0 to 200) and/or `planned_hours`, an optional date range and milestone. Either a person or a team is required, otherwise `400` `allocation_target_required`.',
            '',
            'Records an audit event and emits `projects.allocation.created`, which notifies the allocated person.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createAllocation(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Body() dto: CreateAllocationDto) {
        return this.items.create(ctx, projectId, 'allocations', { ...dto });
    }

    @Patch('allocations/:id')
    @RequirePermission('projects.members.manage')
    @ApiOperation({
        summary: 'Update an allocation',
        description: 'Updates the fields you send. Records an audit event and emits `projects.allocation.updated`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the allocation (UUID). It must belong to the project in the path.' })
    updateAllocation(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAllocationDto) {
        return this.items.update(ctx, projectId, 'allocations', id, { ...dto });
    }

    @Delete('allocations/:id')
    @RequirePermission('projects.members.manage')
    @ApiOperation({
        summary: 'Delete an allocation',
        description: 'Permanently deletes the allocation; allocations are planning links and do not go to the trash. Records an audit event, emits `projects.allocation.deleted` and returns `{ success: true }`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the allocation (UUID). It must belong to the project in the path.' })
    removeAllocation(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.remove(ctx, projectId, 'allocations', id);
    }

    // --- actions ---

    @Post('milestones/:id/complete')
    @RequirePermission('projects.milestones.manage')
    @ApiOperation({
        summary: 'Complete a milestone',
        description: [
            'Marks the milestone `COMPLETED`: sets `completed_at`, progress to 100% and `actual_date` to today when empty, records an audit event and emits `projects.milestone.status_changed`.',
            '',
            'When the milestone is a billing milestone (`is_billing_milestone: true`) it also emits `projects.milestone.billing_completed`, which Billing uses to prepare the invoice for that milestone. Returns the updated milestone.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the milestone (UUID). It must belong to the project in the path.' })
    completeMilestone(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.completeMilestone(ctx, projectId, id);
    }

    @Post('deliverables/:id/submit')
    @RequirePermission('projects.deliverables.manage')
    @ApiOperation({
        summary: 'Submit a deliverable for review',
        description: [
            'Sets the deliverable to `SUBMITTED` and records `submitted_at`. When the deliverable is `customer_visible`, the customer can review it in the Customer Portal.',
            '',
            'Returns `409` `deliverable_already_accepted` for an accepted deliverable. Records an audit event and emits `projects.deliverable.submitted`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID). It must belong to the project in the path.' })
    submitDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.submitDeliverable(ctx, projectId, id);
    }

    @Post('deliverables/:id/review')
    @RequirePermission('projects.deliverables.manage')
    @ApiOperation({
        summary: 'Review a deliverable',
        description: [
            'Records a review decision on the deliverable and sets its status to the decision: `ACCEPTED`, `CHANGES_REQUESTED` or `REJECTED`. Each decision is kept as a review record with your optional `comment`.',
            '',
            "Accepting is normally done by the customer in the portal. Recording `ACCEPTED` here counts as accepting on the customer's behalf: it needs `projects.deliverables.accept_on_behalf` (`403` `permission_denied`), sets `accepted_at` and stores an acceptance record with you and the optional `on_behalf_of_contact_id`. This is logged as a sensitive audit event.",
            '',
            'Emits `projects.deliverable.accepted`, `projects.deliverable.changes_requested` or `projects.deliverable.rejected`, which notifies the deliverable owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID). It must belong to the project in the path.' })
    reviewDeliverable(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDeliverableDto) {
        return this.items.reviewDeliverable(ctx, projectId, id, dto);
    }

    @Post('status-updates/:id/publish')
    @RequirePermission('projects.status_updates.publish')
    @ApiOperation({
        summary: 'Publish a status update',
        description: [
            "Publishes a draft status update, including AI drafts after review. The project takes over the update's `health` and `progress_percent` when they are set, the update is marked as not AI-generated, every active project member except the publisher gets a notification, and `projects.status_update.published` is emitted.",
            '',
            'Publishing an update that is already published changes nothing and returns it as is.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the status update (UUID). It must belong to the project in the path.' })
    publishStatusUpdate(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.items.publishStatusUpdate(ctx, projectId, id);
    }

    @Post('change-requests/:id/decide')
    @RequirePermission('projects.change_requests.approve')
    @ApiOperation({
        summary: 'Decide on a change request',
        description: [
            'Approves or rejects a change request. `APPROVED` records `approved_at` and you as the approver; `REJECTED` stores `reason` as `rejected_reason`.',
            '',
            'Returns `409` `change_request_already_decided` when the request is already approved, rejected or implemented. The decision is logged as a sensitive audit event and emits `projects.change_request.approved` or `projects.change_request.rejected`, which notifies the requester.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the change request (UUID). It must belong to the project in the path.' })
    decideChangeRequest(@CurrentOrg() ctx: OrgContext, @Param('projectId', ParseUUIDPipe) projectId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideChangeRequestDto) {
        return this.items.decideChangeRequest(ctx, projectId, id, dto);
    }
}
