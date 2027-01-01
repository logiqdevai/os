import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProjectsService } from '../services/projects.service';
import { SaveProjectAsTemplateDto } from '../dto/project-settings.dto';
import { AddProjectMemberDto, CreateProjectDto, ReopenProjectDto, UpdateProjectDto, UpdateProjectMemberDto } from '../dto/create-project.dto';
import {
    DeleteProjectQuery,
    DeleteProjectQuerySchema,
    LookupQuery,
    LookupQuerySchema,
    MilestoneQuery,
    MilestoneQuerySchema,
    ProjectQuery,
    ProjectQuerySchema,
    RaidQuery,
    RaidQuerySchema,
    WorkloadQuery,
    WorkloadQuerySchema,
} from '../dto/project-query.schema';

/** 05 Projects — project records, lifecycle, members, favorites and cross-project views. Static paths come before `:id`. */
@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectsController {
    constructor(private readonly projects: ProjectsService) { }

    @Get()
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List projects',
        description: [
            'Returns a paginated list of the projects you can see. Organization-wide readers see every project; everyone else sees projects in their branch, team, project or customer scope plus projects they own or are an active member of.',
            '',
            '**Filters.** Combine `status_id`, `status_category`, `health`, `priority`, `type_id`, `owner_id`, `member_id`, `company_id`, `contact_id` (a CRM contact who is a stakeholder), `team_id`, `tag_id` and `favorites`. Filter the target completion date with `due` (`overdue`, `week`, `month`, `next_30_days`, `quarter`, `none`) or `target_from` / `target_to`, and the planned start with `start_from` / `start_to` (YYYY-MM-DD). `owner_id` and `member_id` accept `me`. Archived projects are left out unless you pass `archived=true`, which returns only archived ones. Projects in a completed, cancelled or archived status category are hidden unless you pass `include_closed=true` or filter by `status_id` / `status_category`.',
            '',
            '**Search and sorting.** `search` matches the project name, code and customer name. `order_by` accepts `name`, `created_at`, `updated_at`, `target_completion`, `priority`, `health` or `progress_percent`; the default is `updated_at` descending.',
            '',
            'Each row includes its status, type, customer, owner and team, `is_favorite`, `task_counts` (`total`, `done`), the next open dated milestone as `next_milestone` (with `overdue`) and the active member count. `budget_amount` is `null` unless you hold `projects.finance.read`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProjectQuerySchema)) query: ProjectQuery) {
        return this.projects.findAll(ctx, query);
    }

    @Get('lookup')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Look up projects for a picker',
        description: [
            'Returns a short list of active (non-archived) projects you can see, for project pickers in other parts of the product such as time tracking, billing or support.',
            '',
            '`search` matches the project name or code, and `company_id` limits results to one customer. Results are ordered by most recently updated and capped by `limit` (default 20, maximum 50). Each row has `id`, `name`, `code`, `color`, `health`, `company_id`, `team_id`, the customer and the status. The response is a plain array, not paginated.',
        ].join('\n'),
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: LookupQuery) {
        return this.projects.lookup(ctx, query);
    }

    @Get('people')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List people for owner and member pickers',
        description: [
            "Returns up to 50 active members of the organization, for choosing a project owner or adding project members. Each entry is a membership with the person's name, email and job title, ordered by first name.",
            '',
            '`search` matches display name, first name, last name or email. Only `search` is used by this endpoint; `company_id` and `limit` are ignored.',
        ].join('\n'),
    })
    people(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: LookupQuery) {
        return this.projects.people(ctx, query.search);
    }

    @Get('favorites')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List your favorite projects',
        description: 'Returns the non-archived projects you have starred, ordered by name, with `id`, `name`, `color` and `health`. Favorites are personal to your membership; callers without a membership (for example some API keys) get an empty array.',
    })
    favorites(@CurrentOrg() ctx: OrgContext) {
        return this.projects.favorites(ctx);
    }

    @Get('portfolio')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get portfolio KPIs',
        description: [
            'Returns a portfolio summary across all non-archived projects you can see, for dashboards.',
            '',
            '- `totals`: project and active-project counts, health counts (`on_track`, `at_risk`, `critical` which includes blocked, `unknown_health`), completed projects, overdue milestones and tasks, open blockers, and budgeted vs logged hours for active projects.',
            '- `by_status_category` and `by_health`: counts per status category (all projects) and per health (active projects).',
            '- `at_risk`: up to 10 active projects whose health is `AT_RISK`, `BLOCKED` or `CRITICAL`.',
            '- `upcoming_milestones` (next 14 days) and `overdue_milestones`: up to 10 each.',
            '- `budget`: up to 8 active projects with an hour budget, sorted by burn percentage.',
            '',
            'Active means the status category is not completed, cancelled or archived. Money amounts are `null` unless you hold `projects.finance.read`.',
        ].join('\n'),
    })
    portfolio(@CurrentOrg() ctx: OrgContext) {
        return this.projects.portfolio(ctx);
    }

    @Get('milestones')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List milestones across projects',
        description: [
            'Returns a paginated list of milestones from every non-archived project you can see, for cross-project milestone views.',
            '',
            'Filter by `project_id`, `status`, `billing`, `customer_visible`, a planned-date range (`from`, `to`) or `overdue=true` (open milestones whose planned date has passed). `search` matches the milestone name and the project name. Results are sorted by planned date (undated last); `order_direction` sets the direction, ascending unless you pass `desc`.',
            '',
            'Each milestone includes its project and customer, task and deliverable counts, the resolved `owner` and a computed `overdue` flag.',
        ].join('\n'),
    })
    milestones(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MilestoneQuerySchema)) query: MilestoneQuery) {
        return this.projects.milestones(ctx, query);
    }

    @Get('raid')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List the RAID log across projects',
        description: [
            'Returns a paginated list of risks, issues, decisions or dependencies from every non-archived project you can see. Choose the register with `kind` (default `risks`).',
            '',
            '- `risks`: filter by `severity`, `risk_status`, `owner_id` and `search` (title). `open=true` keeps `OPEN` and `MONITORING` risks when `risk_status` is not given. Sorted by severity, then newest.',
            '- `issues`: filter by `issue_kind` (`ISSUE` or `BLOCKER`), `severity`, `owner_id`, `search`; `open=true` keeps `OPEN` and `IN_PROGRESS` issues. Each row includes the linked task.',
            '- `decisions`: filter by `search`. Sorted by decision date, newest first.',
            '- `dependencies`: filter by `owner_id`; `open=true` keeps `OPEN` dependencies.',
            '',
            '`project_id` narrows any register to one project and `owner_id` accepts `me`. Every row includes its project and the resolved `owner` (the decision maker for decisions).',
        ].join('\n'),
    })
    raid(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RaidQuerySchema)) query: RaidQuery) {
        return this.projects.raid(ctx, query);
    }

    @Get('workload')
    @RequireAnyPermission('projects.portfolio.read', 'projects.members.manage')
    @ApiOperation({
        summary: 'Get team workload',
        description: [
            'Returns planned allocation per person across the non-archived projects you can see, for capacity planning.',
            '',
            'The period defaults to today plus 27 days; set it with `from` and `to` (`YYYY-MM-DD`). For each person the response combines explicit allocations that overlap the period with their active memberships in projects that are not completed (a membership is skipped when the person already has an allocation on that project). Each person has `total_percent`, `total_hours`, the per-project breakdown with `source` (`allocation` or `member`), their open task count across the organization and `over_allocated` (`total_percent` above 100). People are sorted by `total_percent`, highest first.',
            '',
            'Narrow with `team_id` (current members of a team) or `project_id`.',
        ].join('\n'),
    })
    workload(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(WorkloadQuerySchema)) query: WorkloadQuery) {
        return this.projects.workload(ctx, query);
    }

    @Post()
    @RequirePermission('projects.projects.create')
    @ApiOperation({
        summary: 'Create a project',
        description: [
            "Creates a project. The owner is `owner_membership_id`, or you when omitted; the owner is added as a member with the role label \"Project manager\", together with anyone in `member_ids`. The status defaults to the organization's default status, and a unique slug is generated from the name.",
            '',
            "**From a template.** With `template_id`, the template's current version is copied into the project: milestones, workstreams, deliverables, checklists and tasks, with dates calculated as day offsets from `planned_start` (or today). The project keeps a link to the exact template version.",
            '',
            "**From a deal.** With `deal_id`, the CRM deal is linked to the new project and the customer defaults to the deal's company. This needs `crm.deals.read` and the deal must be in your deal scope.",
            '',
            "**From a contract.** With `contract_id`, the contract is linked to the new project as its primary project (the same link as `POST /contracts/{id}/projects`) and the customer defaults to the contract's primary company. This needs `contracts.contracts.update` and the contract must be in your contract scope. Send `deal_id` too to link the deal the contract came from.",
            '',
            'Budget fields (`budget_hours`, `budget_amount`, `currency`) need `projects.projects.manage_budgets`, `member_ids` needs `projects.members.manage` or `projects.projects.manage_members`, and `contract_id` needs `contracts.contracts.update` (`403` `permission_denied`). Other errors: `400` `reference_not_found`, `project_template_not_found` or `project_status_not_found`; `404` `deal_not_found` or `contract_not_found`; `409` `project_code_taken`, `project_code_taken_trashed`, `deal_has_project` or `deal_project_trashed`.',
            '',
            'Records an audit event and emits `projects.project.created`. Returns the project as `GET /projects/{id}` does.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProjectDto) {
        return this.projects.create(ctx, dto);
    }

    @Get(':id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a project',
        description: [
            'Returns one project with its status, type, customer, owner, team, branch, template and version, parent project, linked CRM deals, active members (with project role), tags and `is_favorite`.',
            '',
            "`allowed_statuses` lists the statuses the project may move to next, based on the current status's allowed transitions (all statuses when none are configured). `summary` contains task counts (`total`, `done`, `in_progress`, `open`, `overdue`, and `all` including archived and cancelled tasks), milestone counts with the next open milestone, open risks, issues and blockers, pending change requests, logged hours and the latest published status update.",
            '',
            '`budget_amount` is `null` unless you hold `projects.finance.read`. Returns `404` `project_not_found` when the project does not exist or is outside your scope.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.findOne(ctx, id);
    }

    @Patch(':id')
    @RequirePermission('projects.projects.update')
    @ApiOperation({
        summary: 'Update a project',
        description: [
            'Updates the fields you send; omitted fields are left unchanged. `template_id`, `deal_id` and `member_ids` are ignored here (use the member endpoints to manage members).',
            '',
            '**Status changes.** A new `status_id` must be an allowed transition from the current status, otherwise `409` `project_status_transition_not_allowed`. Moving into a completed category needs `projects.projects.complete` and passed gates (`409` `project_gates_pending`) and sets `completed_at`, `actual_completion` and 100% progress. Moving into a cancelled category sets `cancelled_at`. Leaving a completed or cancelled status needs `projects.projects.reopen`. Moving into an in-progress category sets `actual_start` if it is empty.',
            '',
            'Budget fields need `projects.projects.manage_budgets` (`403` `permission_denied`). A taken `code` returns `409` `project_code_taken` (or `project_code_taken_trashed`).',
            '',
            'Records audit events and emits `projects.project.updated`, plus `projects.project.health_changed` and `projects.project.status_changed` (or `projects.project.completed`) when those change. Returns the full project.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectDto) {
        return this.projects.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('projects.projects.delete')
    @ApiOperation({
        summary: 'Delete a project',
        description: [
            'Moves a project to the Projects trash. It can be restored from the trash until the trash period ends, after which it is permanently deleted.',
            '',
            "The `tasks` query parameter decides what happens to the project's tasks:",
            '',
            '- `delete` (default): the tasks go to the trash with the project and come back if it is restored. This needs `tasks.tasks.delete` when the project has tasks, otherwise `403` `project_delete_tasks_forbidden`.',
            '- `keep`: the tasks stay live and lose their project.',
            '',
            'Milestones, deliverables, RAID items, status updates and governance records stay with the project. Time entries, invoices and other records that only reference the project keep their history and lose the link when the project is purged.',
            '',
            'Returns `id`, `trashed`, `purge_at` and `tasks` (`mode`, `trashed`, `kept`).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(DeleteProjectQuerySchema)) query: DeleteProjectQuery) {
        return this.projects.remove(ctx, id, query);
    }

    @Post(':id/archive')
    @RequirePermission('projects.projects.archive')
    @ApiOperation({
        summary: 'Archive a project',
        description: [
            'Sets `archived_at` on the project. Archived projects are hidden from lists, pickers, the portfolio and timelines but stay readable by ID and are never purged; restore them with `POST /projects/{id}/restore`. Archiving does not change the project status.',
            '',
            'Records an audit event and emits `projects.project.archived`. Returns the updated project record.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('projects.projects.archive')
    @ApiOperation({
        summary: 'Restore an archived project',
        description: [
            'Clears `archived_at` so the project shows up again in lists, pickers and the portfolio. This is not the trash restore: projects moved to the trash are restored from the trash.',
            '',
            'Records an audit event and emits `projects.project.restored`. Returns the updated project record.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.restore(ctx, id);
    }

    @Post(':id/complete')
    @RequirePermission('projects.projects.complete')
    @ApiOperation({
        summary: 'Complete a project',
        description: [
            'Moves the project to the first status in the completed category and sets `completed_at`, `actual_completion` (today), progress to 100% and health to `HEALTHY`.',
            '',
            'Completion is refused with `409` `project_gates_pending` while any gate that blocks completion is not passed or waived, or any required checklist item is open; the response lists the `gates` and `checklist_items` that block it. Other errors: `409` `project_already_completed`, and `409` `project_status_missing` when the organization has no status in the completed category.',
            '',
            'Records an audit event and emits `projects.project.completed`. Returns the full project.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.complete(ctx, id);
    }

    @Post(':id/reopen')
    @RequirePermission('projects.projects.reopen')
    @ApiOperation({
        summary: 'Reopen a project',
        description: [
            'Reopens a completed or cancelled project: it moves to the first status in the in-progress category, `completed_at`, `cancelled_at` and `actual_completion` are cleared and `reopened_at` is set. The optional `reason` is stored in the audit event.',
            '',
            'Returns `409` `project_not_closed` when the project is neither completed nor cancelled. Emits `projects.project.reopened` and returns the full project.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReopenProjectDto) {
        return this.projects.reopen(ctx, id, dto.reason);
    }

    @Post(':id/save-as-template')
    @RequirePermission('projects.projects.read', 'projects.settings.manage')
    @ApiOperation({
        summary: 'Save a project as a template',
        description: [
            "Creates a new project template (version 1) from this project's plan: its milestones, workstreams, deliverables and checklists. With `include_tasks: true` its open top-level tasks are copied too. Dates become day offsets from the project's planned start (or actual start, or creation date).",
            '',
            "`name` defaults to \"<project name> template\"; `description` and `type_id` default to the project's own. The project itself is not changed, and projects later created from the template are not linked to this project's tasks.",
            '',
            'Records an audit event on the project. Returns the new template with its version history, as `GET /project-templates/{id}` does.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    saveAsTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveProjectAsTemplateDto) {
        return this.projects.saveAsTemplate(ctx, id, dto);
    }

    @Post(':id/favorite')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Add a project to favorites',
        description: [
            'Stars the project for you. Idempotent: starring a project that is already a favorite succeeds. Returns `{ is_favorite: true }`.',
            '',
            'Favorites belong to a membership; callers without one get `400` `favorites_need_member`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.setFavorite(ctx, id, true);
    }

    @Delete(':id/favorite')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Remove a project from favorites',
        description: 'Removes the project from your favorites. Idempotent: it succeeds even if the project was not starred. Returns `{ is_favorite: false }`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    unfavorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.setFavorite(ctx, id, false);
    }

    @Get(':id/members')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List project members',
        description: "Returns the project's active members in the order they joined, each with the person (membership and user summary), `role_label`, project `role` and `allocation_percent`. Members who left are not included.",
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    members(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.projects.listMembers(ctx, id);
    }

    @Post(':id/members')
    @RequireAnyPermission('projects.members.manage', 'projects.projects.manage_members')
    @ApiOperation({
        summary: 'Add a project member',
        description: [
            'Adds an organization member to the project, with an optional free-text `role_label`, a project `role_id` and an `allocation_percent`. Adding someone who left the project earlier reactivates them with the new values.',
            '',
            'Errors: `400` `membership_not_found` when the person is not in the organization, `400` `role_not_found` for an unknown role. Records an audit event and emits `projects.member.added`, which notifies the new member. Returns the member row.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    addMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddProjectMemberDto) {
        return this.projects.addMember(ctx, id, dto);
    }

    @Patch(':id/members/:membershipId')
    @RequireAnyPermission('projects.members.manage', 'projects.projects.manage_members')
    @ApiOperation({
        summary: 'Update a project member',
        description: [
            "Changes a member's `role_label`, project `role_id` or `allocation_percent`. `is_active: false` marks the person as having left the project (sets `left_at`); `is_active: true` brings them back.",
            '',
            'Returns `404` `project_member_not_found` when the person was never a member. Records an audit event and returns the updated member row.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the project member (UUID): the person\'s organization membership, not the project member row.' })
    updateMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string, @Body() dto: UpdateProjectMemberDto) {
        return this.projects.updateMember(ctx, id, membershipId, dto);
    }

    @Delete(':id/members/:membershipId')
    @RequireAnyPermission('projects.members.manage', 'projects.projects.manage_members')
    @ApiOperation({
        summary: 'Remove a project member',
        description: [
            'Marks the member as having left the project (`is_active: false`, `left_at` set). The membership row is kept so history and reports stay intact; adding the person again reactivates it.',
            '',
            'Returns `404` `project_member_not_found` when the person is not an active member. Records an audit event, emits `projects.member.removed` and returns `{ success: true }`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the project member (UUID): the person\'s organization membership, not the project member row.' })
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.projects.removeMember(ctx, id, membershipId);
    }
}
