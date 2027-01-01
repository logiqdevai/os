import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProjectGovernanceService } from '../services/project-governance.service';
import {
    AcceptHandoverInput,
    AcceptHandoverSchema,
    ChecklistItemInput,
    ChecklistItemSchema,
    CreateChecklistInput,
    CreateChecklistSchema,
    CreateGateInput,
    CreateGateSchema,
    CreateHandoverInput,
    CreateHandoverSchema,
    CreateReviewInput,
    CreateReviewSchema,
    DecideGateInput,
    DecideGateSchema,
    UpdateChecklistInput,
    UpdateChecklistItemInput,
    UpdateChecklistItemSchema,
    UpdateChecklistSchema,
    UpdateCloseoutInput,
    UpdateCloseoutSchema,
    UpdateGateInput,
    UpdateGateSchema,
    UpdateHandoverInput,
    UpdateHandoverSchema,
    UpdateReviewInput,
    UpdateReviewSchema,
} from '../dto/project-governance.schema';

const Uuid = (name: string) => Param(name, ParseUUIDPipe);

/**
 * 05 §46–49, §71–74, §92–94, §102–103 — gates, reviews, checklists, handovers, closeout of one project.
 * Reads: projects.projects.read · edits: projects.projects.update · gate decisions: projects.gates.decide* ·
 * close: projects.projects.complete · accept a handover: the receiving owner/team (checked in the service).
 */
@ApiTags('Projects · Governance & closeout')
@ApiBearerAuth()
@Controller('projects/:projectId')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectGovernanceController {
    constructor(private readonly gov: ProjectGovernanceService) { }

    // --- gates ---

    @Get('gates')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List gates',
        description: [
            'Returns the approval and quality gates of the project, in their sort order. Each gate includes its milestone (with planned date), its approver, its `status` (`PENDING`, `PASSED`, `FAILED` or `WAIVED`), the decision comment and `blocks_completion`.',
            '',
            'A gate with `blocks_completion: true` must be passed or waived before the project can be completed.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listGates(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string) { return this.gov.listGates(ctx, pid); }

    @Post('gates')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Create a gate',
        description: [
            'Adds an approval or quality gate to the project, optionally tied to a milestone and assigned to an approver. `kind` defaults to `APPROVAL`, `blocks_completion` to `false`, and new gates go to the end of the list unless you send `sort_order`. The gate starts as `PENDING`.',
            '',
            'When an approver is set, they get an approval request notification. An approver outside the organization or a milestone from another project returns `400` `reference_not_found`. Records an audit event and emits `projects.gate.created`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createGate(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(CreateGateSchema)) dto: CreateGateInput) { return this.gov.createGate(ctx, pid, dto); }

    @Patch('gates/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a gate',
        description: [
            "Updates the gate's name, description, kind, milestone, approver, `blocks_completion` or sort order. The decision itself is changed only through the decide and reopen endpoints.",
            '',
            'Assigning a new approver to a pending gate notifies them and emits `projects.gate.approval_requested`; any other change emits `projects.gate.updated`. Records an audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the gate (UUID). It must belong to the project in the path.' })
    updateGate(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(UpdateGateSchema)) dto: UpdateGateInput) { return this.gov.updateGate(ctx, pid, id, dto); }

    @Delete('gates/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Delete a gate',
        description: 'Moves the gate to the Projects trash, where it can be restored until the trash period ends. A gate in the trash no longer blocks completion. Returns `id`, `trashed` and `purge_at`, or `404` `project_gate_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the gate (UUID). It must belong to the project in the path.' })
    removeGate(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string) { return this.gov.removeGate(ctx, pid, id); }

    @Post('gates/:id/decide')
    @RequirePermission('projects.gates.decide')
    @ApiOperation({
        summary: 'Decide on a gate',
        description: [
            'Records a gate decision: `PASSED`, `FAILED` or `WAIVED`, with `decided_at` set to now. A `comment` is required for `FAILED` and `WAIVED` and is stored as the decision comment.',
            '',
            'Returns `409` `gate_already_decided` when the gate already has that status. A decided gate can be changed to another decision directly, or put back to pending with `POST .../gates/{id}/reopen`.',
            '',
            'The decision is logged as a sensitive audit event. Emits `projects.gate.decided`, which notifies the project owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the gate (UUID). It must belong to the project in the path.' })
    decideGate(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(DecideGateSchema)) dto: DecideGateInput) { return this.gov.decideGate(ctx, pid, id, dto); }

    @Post('gates/:id/reopen')
    @RequirePermission('projects.gates.decide')
    @ApiOperation({
        summary: 'Reopen a gate',
        description: [
            'Puts a passed, failed or waived gate back to `PENDING` and clears its decision comment and date, for example after the problems behind a failed quality gate are fixed. The approver is asked to decide again.',
            '',
            'Returns `409` `gate_pending` when the gate is already pending. Records an audit event and emits `projects.gate.approval_requested`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the gate (UUID). It must belong to the project in the path.' })
    reopenGate(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string) { return this.gov.reopenGate(ctx, pid, id); }

    // --- reviews ---

    @Get('reviews')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List reviews',
        description: "Returns the reviews and retrospectives of the project, most recent `held_at` first (reviews without a date come first). Each review includes the resolved `facilitator`, `participant_people`, and its `actions` with each action's owner and linked task (with its identifier, for example `WEB-42`).",
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listReviews(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string) { return this.gov.listReviews(ctx, pid); }

    @Post('reviews')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Create a review',
        description: [
            'Records a review or retrospective of the project: its `type` (kickoff, milestone, delivery, quality, customer, post-project or retrospective), when it was held, the facilitator and participants, findings, decisions, what went well and wrong, root causes, lessons and follow-up `actions`.',
            '',
            'Participants receive an invitation notification and action owners an assignment notification. People outside the organization or a milestone from another project return `400` `reference_not_found`. Records an audit event and emits `projects.review.created`.',
            '',
            'A retrospective or post-project review counts towards the closeout requirements.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createReview(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(CreateReviewSchema)) dto: CreateReviewInput) { return this.gov.createReview(ctx, pid, dto); }

    @Patch('reviews/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a review',
        description: 'Updates the fields you send. `participants` and `actions` replace the stored lists entirely, so send the full list, including any `task_id` already set on an action. Records an audit event.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the review (UUID). It must belong to the project in the path.' })
    updateReview(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(UpdateReviewSchema)) dto: UpdateReviewInput) { return this.gov.updateReview(ctx, pid, id, dto); }

    @Delete('reviews/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Delete a review',
        description: 'Moves the review to the Projects trash, where it can be restored until the trash period ends. Tasks created from its actions are kept. Returns `id`, `trashed` and `purge_at`, or `404` `project_review_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the review (UUID). It must belong to the project in the path.' })
    removeReview(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string) { return this.gov.removeReview(ctx, pid, id); }

    @Post('reviews/:id/actions/:index/task')
    @RequirePermission('tasks.tasks.create')
    @ApiOperation({
        summary: 'Create a task from a review action',
        description: [
            "Turns one follow-up action of a review into a task in this project. The task takes the action's title, owner (as assignee) and due date, and the action stores the new `task_id`.",
            '',
            'Returns `{ task_id, identifier }`. Errors: `404` `review_action_not_found` when there is no action at that index, `409` `review_action_has_task` when the action already has a task. Records an audit event on the review.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the review (UUID). It must belong to the project in the path.' })
    @ApiParam({ name: 'index', description: "Zero-based position of the action in the review's `actions` array." })
    actionTask(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Param('index', ParseIntPipe) index: number) { return this.gov.createActionTask(ctx, pid, id, index); }

    // --- checklists ---

    @Get('checklists')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List checklists',
        description: [
            'Returns the phase checklists of the project (kickoff, QA, launch and so on) in their sort order, each with its items in order. Every item includes its linked task (with identifier) and who completed it. `progress` gives `total`, `done` and `required_open` per checklist.',
            '',
            'Required items that are still open block project completion.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listChecklists(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string) { return this.gov.listChecklists(ctx, pid); }

    @Post('checklists')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Create a checklist',
        description: 'Adds a checklist to the project with an optional `phase` and initial `items`. Items marked `is_required` must be completed before the project can be completed. The checklist goes to the end of the list. Records an audit event.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createChecklist(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(CreateChecklistSchema)) dto: CreateChecklistInput) { return this.gov.createChecklist(ctx, pid, dto); }

    @Patch('checklists/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a checklist',
        description: 'Renames the checklist or changes its `phase`. Items are managed through the item endpoints. Returns `404` `project_checklist_not_found` when it is not in this project. Records an audit event.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    updateChecklist(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(UpdateChecklistSchema)) dto: UpdateChecklistInput) { return this.gov.updateChecklist(ctx, pid, id, dto); }

    @Delete('checklists/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Delete a checklist',
        description: 'Moves the checklist and its items to the Projects trash, where it can be restored until the trash period ends. Its required items stop blocking completion. Returns `id`, `trashed` and `purge_at`, or `404` `project_checklist_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    removeChecklist(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string) { return this.gov.removeChecklist(ctx, pid, id); }

    @Post('checklists/:id/items')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Add a checklist item',
        description: 'Appends an item to the checklist. Set `is_required: true` when the item must be done before the project can be completed. Records an audit event and returns the item.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    addItem(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(ChecklistItemSchema)) dto: ChecklistItemInput) { return this.gov.addItem(ctx, pid, id, dto); }

    @Patch('checklists/:id/items/:itemId')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a checklist item',
        description: [
            'Ticks, unticks or edits a checklist item. `is_completed: true` records `completed_at` and you as `completed_by`; `false` clears both. You can also change `title`, `is_required` and `sort_order`.',
            '',
            'Records an audit event. Ticking or unticking also emits `projects.checklist_item.completed` or `projects.checklist_item.reopened`. Returns `404` `project_checklist_item_not_found` when the item is not in this checklist.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    @ApiParam({ name: 'itemId', description: 'ID of the checklist item (UUID). It must belong to the checklist in the path.' })
    updateItem(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Uuid('itemId') itemId: string, @Body(new ZodValidationPipe(UpdateChecklistItemSchema)) dto: UpdateChecklistItemInput) {
        return this.gov.updateItem(ctx, pid, id, itemId, dto);
    }

    @Delete('checklists/:id/items/:itemId')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Delete a checklist item',
        description: 'Permanently deletes the item; checklist items do not go to the trash. Records an audit event and returns `{ success: true }`.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    @ApiParam({ name: 'itemId', description: 'ID of the checklist item (UUID). It must belong to the checklist in the path.' })
    removeItem(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Uuid('itemId') itemId: string) { return this.gov.removeItem(ctx, pid, id, itemId); }

    @Post('checklists/:id/items/:itemId/task')
    @RequirePermission('tasks.tasks.create')
    @ApiOperation({
        summary: 'Create a task from a checklist item',
        description: [
            'Creates a task in this project from a checklist item, titled after the item, and links it to the item. Completing the task does not tick the item.',
            '',
            'Returns `{ task_id, identifier }`, or `409` `checklist_item_has_task` when the item already has a task. Records an audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the checklist (UUID). It must belong to the project in the path.' })
    @ApiParam({ name: 'itemId', description: 'ID of the checklist item (UUID). It must belong to the checklist in the path.' })
    itemTask(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Uuid('itemId') itemId: string) { return this.gov.createItemTask(ctx, pid, id, itemId); }

    // --- handovers ---

    @Get('handovers')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List handovers',
        description: [
            'Returns the handovers of the project, newest first, such as sales to delivery or delivery to support. Each handover includes the resolved `new_owner`, `accepted_by`, `from_team` and `to_team`.',
            '',
            '`can_accept` tells you whether you may accept it: the handover must be `PLANNED` or `IN_PROGRESS`, and you must be the named new owner, a current member of the receiving team, or hold `projects.projects.update`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    listHandovers(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string) { return this.gov.listHandovers(ctx, pid); }

    @Post('handovers')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Create a handover',
        description: [
            'Plans a handover of the project between teams or people. `type` says what kind it is, `from_team_id` and `to_team_id` the teams, `new_owner_membership_id` the receiving person, and `details` carries the handover pack: a checklist, open items, a support reference, contacts, notes and document IDs. The handover starts as `PLANNED`.',
            '',
            'The new owner gets an approval request to accept the handover. People or teams outside the organization return `400` `reference_not_found`. Records an audit event and emits `projects.handover.planned`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    createHandover(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(CreateHandoverSchema)) dto: CreateHandoverInput) { return this.gov.createHandover(ctx, pid, dto); }

    @Patch('handovers/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a handover',
        description: [
            'Edits an open handover, or moves it to `IN_PROGRESS` or `CANCELLED` (or back to `PLANNED`). `details` replaces the stored handover pack entirely.',
            '',
            'Returns `409` `handover_closed` for a completed or cancelled handover. A status change notifies the new owner and emits `projects.handover.<status>` (for example `projects.handover.in_progress` or `projects.handover.cancelled`). Records an audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the handover (UUID). It must belong to the project in the path.' })
    updateHandover(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(UpdateHandoverSchema)) dto: UpdateHandoverInput) { return this.gov.updateHandover(ctx, pid, id, dto); }

    @Delete('handovers/:id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Delete a handover',
        description: 'Moves the handover to the Projects trash, where it can be restored until the trash period ends. Returns `id`, `trashed` and `purge_at`, or `404` `project_handover_not_found` when it is not in this project.',
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the handover (UUID). It must belong to the project in the path.' })
    removeHandover(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string) { return this.gov.removeHandover(ctx, pid, id); }

    @Post('handovers/:id/accept')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Accept a handover',
        description: [
            'Accepts an open handover and completes it (`status: COMPLETED`, `accepted_at`, `accepted_by`). An optional `comment` is stored in the handover details as `acceptance_comment`.',
            '',
            'You can accept when you are the named new owner, a current member of the receiving team, or can update the project; otherwise `403` `handover_not_recipient`. With `transfer_ownership: true` the new owner also becomes the project owner and an active member; this needs `projects.projects.update` on the project and a new owner on the handover (`403` `permission_denied`).',
            '',
            'Returns `409` `handover_closed` when the handover is already completed or cancelled. Records an audit event and emits `projects.handover.accepted`, which notifies the project owner.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'id', description: 'ID of the handover (UUID). It must belong to the project in the path.' })
    acceptHandover(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Uuid('id') id: string, @Body(new ZodValidationPipe(AcceptHandoverSchema)) dto: AcceptHandoverInput) { return this.gov.acceptHandover(ctx, pid, id, dto); }

    // --- closeout ---

    @Get('closeout')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get the project closeout',
        description: [
            'Returns everything needed to close the project: the `project` (status and completion dates), the saved `closeout` record (or `null`) with `closed_by`, the `requirements` checklist, the `blockers` and `can_complete`.',
            '',
            'Each requirement has `key`, `label`, `required`, `satisfied` and `detail`. Two are required: `gates` (blocking gates passed or waived) and `required_checklist` (required checklist items done). The rest are advisory: `deliverables` accepted, `customer_acceptance` recorded, no `open_tasks`, `open_issues` resolved, a `retrospective` held and a `handover` completed.',
            '',
            '`can_complete` is `true` when the project is not completed yet and every required item is satisfied.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    closeout(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string) { return this.gov.closeout(ctx, pid); }

    @Put('closeout')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Save the project closeout',
        description: [
            'Creates or updates the closeout record: final status summary, outstanding items, lessons learned, customer outcome, a financial review reference and documentation document IDs. Omitted fields are left unchanged. Each save also stores a snapshot of the current completion requirements.',
            '',
            "`customer_acceptance_recorded: true` records the customer's acceptance now (an earlier timestamp is kept) and `false` clears it. Sending this field needs `projects.deliverables.accept_on_behalf` (`403` `permission_denied`) and is logged as a sensitive audit event. Recording acceptance for the first time emits `projects.closeout.customer_acceptance_recorded`.",
            '',
            'Does not complete the project; use `POST .../closeout/close` for that. Returns the closeout record.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    updateCloseout(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(UpdateCloseoutSchema)) dto: UpdateCloseoutInput) { return this.gov.updateCloseout(ctx, pid, dto); }

    @Post('closeout/close')
    @RequirePermission('projects.projects.complete')
    @ApiOperation({
        summary: 'Close a project',
        description: [
            'Completes the project and then saves the closeout record with `closed_at` and you as `closed_by`. The body is the same as for saving the closeout.',
            '',
            'Completion follows the same rules as `POST /projects/{id}/complete`: it is refused with `409` `project_gates_pending` while blocking gates or required checklist items are open, and with `409` `project_already_completed` or `project_status_missing` when applicable. The project moves to the completed status, progress becomes 100% and `projects.project.completed` is emitted.',
            '',
            'Returns the closeout view, as `GET .../closeout` does.',
        ].join('\n'),
    })
    @ApiParam({ name: 'projectId', description: 'ID of the project (UUID).' })
    close(@CurrentOrg() ctx: OrgContext, @Uuid('projectId') pid: string, @Body(new ZodValidationPipe(UpdateCloseoutSchema)) dto: UpdateCloseoutInput) { return this.gov.close(ctx, pid, dto); }
}
