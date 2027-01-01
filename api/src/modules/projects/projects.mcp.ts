import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ProjectsService } from './services/projects.service';
import { ProjectTimelineService } from './services/project-timeline.service';
import { PortfolioTimelineQuerySchema, ProjectTimelineToolSchema } from './dto/project-timeline.schema';
import { ProjectGovernanceService } from './services/project-governance.service';
import { ProjectSettingsService } from './services/project-settings.service';
import { ProjectAiService } from './services/project-ai.service';
import {
    AcceptHandoverToolSchema,
    AddChecklistItemToolSchema,
    ChecklistItemIdToolSchema,
    CloseProjectToolSchema,
    CreateChecklistToolSchema,
    CreateGateToolSchema,
    CreateHandoverToolSchema,
    CreateReviewToolSchema,
    DecideGateToolSchema,
    ProjectIdSchema,
    ProjectRecordIdSchema,
    ReviewActionTaskToolSchema,
    UpdateChecklistItemToolSchema,
    UpdateChecklistToolSchema,
    UpdateGateToolSchema,
    UpdateHandoverToolSchema,
    UpdateReviewToolSchema,
} from './dto/project-governance.schema';
import { AddProjectMemberSchema, CreateProjectSchema, RemoveProjectMemberSchema, ReopenProjectSchema, UpdateProjectMemberSchema, UpdateProjectSchema } from './dto/create-project.dto';
import {
    CreateProjectStatusSchema,
    CreateProjectTemplateSchema,
    CreateProjectTypeSchema,
    IncludeArchivedSchema,
    PublishTemplateVersionSchema,
    SaveProjectAsTemplateSchema,
    UpdateProjectStatusSchema,
    UpdateProjectTemplateSchema,
    UpdateProjectTypeSchema,
} from './dto/project-settings.dto';
import { DeleteProjectQuerySchema, LookupQuerySchema, MilestoneQuerySchema, ProjectQuerySchema, RaidQuerySchema, WorkloadQuerySchema } from './dto/project-query.schema';
import { DraftStatusUpdateToolSchema } from './dto/project-ai.dto';
import { idInput } from '@/core/mcp/mcp.schemas';

/** `@RequirePermission(a, b)` needs every key: the tool is opened by `a`, the others are checked here like the REST guard. */
function assertAlso(ctx: OrgContext, key: string) {
    if (!ctx.can(key)) throw new ForbiddenException({ code: 'permission_denied', message: `You need the permission ${key}.`, permission: key });
}

/**
 * MCP tools for 05 Projects — projects, members, cross-project views, governance and setup. Child records of one project
 * (milestones, RAID, deliverables, …) are in project-items.mcp.ts. Same service methods and validation as REST.
 */
@Injectable()
export class ProjectsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly projects: ProjectsService,
        private readonly timeline: ProjectTimelineService,
        private readonly governance: ProjectGovernanceService,
        private readonly settings: ProjectSettingsService,
        private readonly ai: ProjectAiService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.PROJECTS, resource_type: 'project' };
        this.registry.registerMany([
            // --- projects ---
            { ...base, name: 'projects_projects_list', description: 'List projects in scope. Completed and cancelled projects are hidden unless include_closed=true or a status_category/status_id filter is given. Filters: search, status_category (PLANNED,IN_PROGRESS,…), health, owner_id ("me"), company_id, contact_id (stakeholder), member_id, team_id, tag_id, due (overdue|week|month|next_30_days|quarter|none), target_from/target_to, start_from/start_to, favorites, include_closed.', permission: 'projects.projects.read', input: ProjectQuerySchema, handler: (ctx, a) => this.projects.findAll(ctx, a) },
            { ...base, name: 'projects_projects_lookup', description: 'Find projects by name or code (small picker result).', permission: 'projects.projects.read', input: LookupQuerySchema, handler: (ctx, a) => this.projects.lookup(ctx, a) },
            { ...base, name: 'projects_projects_get', description: 'Get one project with members, task/milestone counts, open risks and the latest status update.', permission: 'projects.projects.read', input: idInput, handler: (ctx, a) => this.projects.findOne(ctx, a.id) },
            {
                ...base, name: 'projects_projects_delete', description: 'Move a project to the Projects trash (restorable with projects_trash_restore until the trash period ends). tasks: "delete" (default) moves its tasks to the trash with it (needs tasks.tasks.delete; they come back with a restore), "keep" leaves them live without a project.', permission: 'projects.projects.delete', sensitive: true, input: idInput.merge(DeleteProjectQuerySchema),
                handler: (ctx, { id, ...query }) => this.projects.remove(ctx, id, query),
            },
            { ...base, name: 'projects_projects_create', description: 'Create a project, optionally from a template (template_id) and for a customer (company_id).', permission: 'projects.projects.create', input: CreateProjectSchema, handler: (ctx, a) => this.projects.create(ctx, a) },
            {
                ...base, name: 'projects_projects_update', description: 'Update a project (name, status_id following allowed transitions, health, dates, owner, priority).', permission: 'projects.projects.update', input: UpdateProjectSchema,
                handler: (ctx, { id, ...dto }) => this.projects.update(ctx, id, dto),
            },
            { ...base, name: 'projects_projects_complete', description: 'Complete a project (blocking gates must be passed).', permission: 'projects.projects.complete', sensitive: true, input: idInput, handler: (ctx, a) => this.projects.complete(ctx, a.id) },
            {
                ...base, name: 'projects_projects_reopen', description: 'Reopen a completed or cancelled project (moves it to the first in-progress status); reason is stored in the audit event.', permission: 'projects.projects.reopen', input: ReopenProjectSchema,
                handler: (ctx, a) => this.projects.reopen(ctx, a.id, a.reason),
            },
            { ...base, name: 'projects_projects_archive', description: 'Archive a project: hidden from lists, pickers, portfolio and timelines, never purged, status unchanged. Undo with projects_projects_unarchive.', permission: 'projects.projects.archive', input: idInput, handler: (ctx, a) => this.projects.archive(ctx, a.id) },
            { ...base, name: 'projects_projects_unarchive', description: 'Bring an archived project back into lists and the portfolio. Projects in the trash are restored with projects_trash_restore instead.', permission: 'projects.projects.archive', input: idInput, handler: (ctx, a) => this.projects.restore(ctx, a.id) },
            { ...base, name: 'projects_projects_favorite', description: 'Star a project for yourself (idempotent).', permission: 'projects.projects.read', input: idInput, handler: (ctx, a) => this.projects.setFavorite(ctx, a.id, true) },
            { ...base, name: 'projects_projects_unfavorite', description: 'Remove a project from your favorites (idempotent).', permission: 'projects.projects.read', input: idInput, handler: (ctx, a) => this.projects.setFavorite(ctx, a.id, false) },
            { ...base, name: 'projects_favorites_list', description: 'Your starred non-archived projects (id, name, color, health).', permission: 'projects.projects.read', input: z.object({}), handler: (ctx) => this.projects.favorites(ctx) },
            {
                ...base, resource_type: 'project_template', name: 'projects_templates_create_from_project', description: 'Make a project a template: copies its milestones, checklists, deliverables and workstreams (dates become day offsets from the project start) into a new template. Its open top-level tasks are copied only with include_tasks: true.', permission: 'projects.settings.manage', input: SaveProjectAsTemplateSchema,
                handler: (ctx, { id, ...dto }) => { assertAlso(ctx, 'projects.projects.read'); return this.projects.saveAsTemplate(ctx, id, dto); },
            },

            // --- members ---
            { ...base, resource_type: 'project_member', name: 'projects_members_list', description: 'Active members of a project with role_label, project role and allocation_percent.', permission: 'projects.projects.read', input: idInput, handler: (ctx, a) => this.projects.listMembers(ctx, a.id) },
            {
                ...base, resource_type: 'project_member', name: 'projects_people_list', description: 'Up to 50 active organization members for choosing a project owner or member (search matches name or email). Returns membership ids.', permission: 'projects.projects.read', input: LookupQuerySchema.pick({ search: true }),
                handler: (ctx, a) => this.projects.people(ctx, a.search),
            },
            {
                ...base, resource_type: 'project_member', name: 'projects_members_add', description: 'Add an organization member (membership_id) to a project with an optional role_label, role_id and allocation_percent. Re-adding someone who left reactivates them.', permission: 'projects.members.manage', any_permissions: ['projects.projects.manage_members'], sensitive: true, input: AddProjectMemberSchema,
                handler: (ctx, { id, ...dto }) => this.projects.addMember(ctx, id, dto),
            },
            {
                ...base, resource_type: 'project_member', name: 'projects_members_update', description: "Change a project member's role_label, role_id or allocation_percent; is_active false marks them as having left, true brings them back.", permission: 'projects.members.manage', any_permissions: ['projects.projects.manage_members'], sensitive: true, input: UpdateProjectMemberSchema,
                handler: (ctx, { id, membership_id, ...dto }) => this.projects.updateMember(ctx, id, membership_id, dto),
            },
            {
                ...base, resource_type: 'project_member', name: 'projects_members_remove', description: 'Remove a member from a project (marked as left; history is kept and re-adding reactivates them).', permission: 'projects.members.manage', any_permissions: ['projects.projects.manage_members'], sensitive: true, input: RemoveProjectMemberSchema,
                handler: (ctx, a) => this.projects.removeMember(ctx, a.id, a.membership_id),
            },

            // --- cross-project views ---
            { ...base, name: 'projects_portfolio_read', description: 'Portfolio summary: projects by status and health, at-risk projects, upcoming and overdue milestones, hours vs budget.', permission: 'projects.projects.read', input: z.object({}), handler: (ctx) => this.projects.portfolio(ctx) },
            {
                ...base, name: 'projects_workload_read', description: 'Planned allocation per person across projects for a period (default today + 27 days): total_percent, total_hours, per-project breakdown, over_allocated. Filters: from, to, team_id, project_id.', permission: 'projects.portfolio.read', any_permissions: ['projects.members.manage'], input: WorkloadQuerySchema,
                handler: (ctx, a) => this.projects.workload(ctx, a),
            },
            { ...base, resource_type: 'project_milestone', name: 'projects_milestones_list', description: 'Milestones across projects (filters: project_id, status, overdue, billing, from, to).', permission: 'projects.projects.read', input: MilestoneQuerySchema, handler: (ctx, a) => this.projects.milestones(ctx, a) },
            { ...base, resource_type: 'project_risk', name: 'projects_raid_list', description: 'RAID log across projects: kind=risks|issues|decisions|dependencies, open=true for open items.', permission: 'projects.projects.read', input: RaidQuerySchema, handler: (ctx, a) => this.projects.raid(ctx, a) },
            { ...base, name: 'projects_timeline_read', description: 'Portfolio timeline: projects in scope with planned_start/target_completion, milestones, workstreams and dependencies (filters: search, company_id, owner_id, include_closed).', permission: 'projects.projects.read', input: PortfolioTimelineQuerySchema, handler: (ctx, a) => this.timeline.portfolio(ctx, a) },
            {
                ...base, name: 'projects_project_timeline_read', description: 'One project timeline: workstreams, milestones, dated tasks, task and project dependencies, unscheduled tasks.', permission: 'projects.projects.read', input: ProjectTimelineToolSchema,
                handler: (ctx, { project_id, ...q }) => this.timeline.project(ctx, project_id, q),
            },
            {
                ...base, resource_type: 'project_status_update', name: 'projects_status_updates_draft', description: 'Draft (never publish) a status update from recent task, milestone, risk, blocker and decision changes using the organization AI key. Without AI, returns the facts and a fact-based starting point. Publish it with projects_status_update_drafts_publish.', permission: 'projects.status_updates.publish', input: DraftStatusUpdateToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.ai.draftStatusUpdate(ctx, project_id, dto),
            },

            // --- gates ---
            { ...base, resource_type: 'project_gate', name: 'projects_gates_list', description: 'Approval and quality gates of a project (status PENDING/PASSED/FAILED/WAIVED, blocks_completion, approver).', permission: 'projects.projects.read', input: ProjectIdSchema, handler: (ctx, a) => this.governance.listGates(ctx, a.project_id) },
            {
                ...base, resource_type: 'project_gate', name: 'projects_gates_create', description: 'Add an APPROVAL or QUALITY gate; blocks_completion=true stops completion until it is passed or waived.', permission: 'projects.projects.update', input: CreateGateToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.createGate(ctx, project_id, dto),
            },
            {
                ...base, resource_type: 'project_gate', name: 'projects_gates_update', description: 'Edit a gate (name, description, kind, milestone, approver, blocks_completion, sort_order). Decisions use projects_gates_decide / projects_gates_reopen.', permission: 'projects.projects.update', input: UpdateGateToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.updateGate(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_gate', name: 'projects_gates_decide', description: 'Pass, fail or waive a gate (FAILED / WAIVED need a comment).', permission: 'projects.gates.decide', sensitive: true, input: DecideGateToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.decideGate(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_gate', name: 'projects_gates_reopen', description: 'Put a passed, failed or waived gate back to PENDING; the approver is asked to decide again.', permission: 'projects.gates.decide', sensitive: true, input: ProjectRecordIdSchema,
                handler: (ctx, a) => this.governance.reopenGate(ctx, a.project_id, a.id),
            },
            {
                ...base, resource_type: 'project_gate', name: 'projects_gates_delete', description: 'Move a gate to the Projects trash; it no longer blocks completion (restorable with projects_trash_restore).', permission: 'projects.projects.update', sensitive: true, input: ProjectRecordIdSchema,
                handler: (ctx, a) => this.governance.removeGate(ctx, a.project_id, a.id),
            },

            // --- reviews ---
            { ...base, resource_type: 'project_review', name: 'projects_reviews_list', description: 'Reviews and retrospectives of a project with their actions.', permission: 'projects.projects.read', input: ProjectIdSchema, handler: (ctx, a) => this.governance.listReviews(ctx, a.project_id) },
            {
                ...base, resource_type: 'project_review', name: 'projects_reviews_create', description: 'Record a review or retrospective (type KICKOFF, MILESTONE, DELIVERY, QUALITY, CUSTOMER, POST_PROJECT, RETROSPECTIVE) with findings, lessons and actions.', permission: 'projects.projects.update', input: CreateReviewToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.createReview(ctx, project_id, dto),
            },
            {
                ...base, resource_type: 'project_review', name: 'projects_reviews_update', description: 'Edit a review. participants and actions replace the stored lists, so send the full list (keep task_id on actions).', permission: 'projects.projects.update', input: UpdateReviewToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.updateReview(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_review', name: 'projects_reviews_delete', description: 'Move a review to the Projects trash; tasks created from its actions are kept.', permission: 'projects.projects.update', sensitive: true, input: ProjectRecordIdSchema,
                handler: (ctx, a) => this.governance.removeReview(ctx, a.project_id, a.id),
            },
            {
                ...base, resource_type: 'project_review', name: 'projects_review_actions_create_task', description: 'Turn one review action (index = zero-based position in actions) into a task in the project. Returns task_id and identifier.', permission: 'tasks.tasks.create', input: ReviewActionTaskToolSchema,
                handler: (ctx, a) => this.governance.createActionTask(ctx, a.project_id, a.id, a.index),
            },

            // --- checklists ---
            { ...base, resource_type: 'project_checklist', name: 'projects_checklists_list', description: 'Phase checklists (kickoff … closeout) with items; required open items block completion.', permission: 'projects.projects.read', input: ProjectIdSchema, handler: (ctx, a) => this.governance.listChecklists(ctx, a.project_id) },
            {
                ...base, resource_type: 'project_checklist', name: 'projects_checklists_create', description: 'Add a checklist with an optional phase (kickoff, discovery, development, qa, launch, handover, closeout, custom) and initial items (is_required items block completion).', permission: 'projects.projects.update', input: CreateChecklistToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.createChecklist(ctx, project_id, dto),
            },
            {
                ...base, resource_type: 'project_checklist', name: 'projects_checklists_update', description: 'Rename a checklist or change its phase.', permission: 'projects.projects.update', input: UpdateChecklistToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.updateChecklist(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_checklist', name: 'projects_checklists_delete', description: 'Move a checklist and its items to the Projects trash; its required items stop blocking completion.', permission: 'projects.projects.update', sensitive: true, input: ProjectRecordIdSchema,
                handler: (ctx, a) => this.governance.removeChecklist(ctx, a.project_id, a.id),
            },
            {
                ...base, resource_type: 'project_checklist_item', name: 'projects_checklist_items_create', description: 'Append an item to a checklist (is_required=true when it must be done before completion).', permission: 'projects.projects.update', input: AddChecklistItemToolSchema,
                handler: (ctx, { project_id, checklist_id, ...dto }) => this.governance.addItem(ctx, project_id, checklist_id, dto),
            },
            {
                ...base, resource_type: 'project_checklist_item', name: 'projects_checklist_items_update', description: 'Tick or untick a checklist item (is_completed) or edit it.', permission: 'projects.projects.update', input: UpdateChecklistItemToolSchema,
                handler: (ctx, { project_id, checklist_id, id, ...dto }) => this.governance.updateItem(ctx, project_id, checklist_id, id, dto),
            },
            {
                ...base, resource_type: 'project_checklist_item', name: 'projects_checklist_items_delete', description: 'Delete a checklist item permanently (items do not go to the trash).', permission: 'projects.projects.update', sensitive: true, input: ChecklistItemIdToolSchema,
                handler: (ctx, a) => this.governance.removeItem(ctx, a.project_id, a.checklist_id, a.id),
            },
            {
                ...base, resource_type: 'project_checklist_item', name: 'projects_checklist_items_create_task', description: 'Create a task in the project from a checklist item and link it (completing the task does not tick the item). Returns task_id and identifier.', permission: 'tasks.tasks.create', input: ChecklistItemIdToolSchema,
                handler: (ctx, a) => this.governance.createItemTask(ctx, a.project_id, a.checklist_id, a.id),
            },

            // --- handovers ---
            { ...base, resource_type: 'project_handover', name: 'projects_handovers_list', description: 'Handovers of a project, newest first, with teams, new owner and can_accept (whether you may accept it).', permission: 'projects.projects.read', input: ProjectIdSchema, handler: (ctx, a) => this.governance.listHandovers(ctx, a.project_id) },
            {
                ...base, resource_type: 'project_handover', name: 'projects_handovers_create', description: 'Plan a handover (e.g. delivery_to_support) to a team and/or new owner, with a checklist and notes.', permission: 'projects.projects.update', input: CreateHandoverToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.createHandover(ctx, project_id, dto),
            },
            {
                ...base, resource_type: 'project_handover', name: 'projects_handovers_update', description: 'Edit an open handover or move it to PLANNED, IN_PROGRESS or CANCELLED; details replaces the stored handover pack. Completion happens with projects_handovers_accept.', permission: 'projects.projects.update', input: UpdateHandoverToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.updateHandover(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_handover', name: 'projects_handovers_accept', description: 'Accept and complete an open handover (you must be the new owner, on the receiving team, or able to update the project). transfer_ownership=true also makes the new owner the project owner.', permission: 'projects.projects.read', sensitive: true, input: AcceptHandoverToolSchema,
                handler: (ctx, { project_id, id, ...dto }) => this.governance.acceptHandover(ctx, project_id, id, dto),
            },
            {
                ...base, resource_type: 'project_handover', name: 'projects_handovers_delete', description: 'Move a handover to the Projects trash (restorable with projects_trash_restore).', permission: 'projects.projects.update', sensitive: true, input: ProjectRecordIdSchema,
                handler: (ctx, a) => this.governance.removeHandover(ctx, a.project_id, a.id),
            },

            // --- closeout ---
            { ...base, resource_type: 'project_closeout', name: 'projects_closeout_read', description: 'Closeout record and completion requirements (which gates / required checklist items still block completion).', permission: 'projects.projects.read', input: ProjectIdSchema, handler: (ctx, a) => this.governance.closeout(ctx, a.project_id) },
            {
                ...base, resource_type: 'project_closeout', name: 'projects_closeout_update', description: 'Save the closeout record (summary, outstanding items, lessons, customer outcome, documents) without completing the project. customer_acceptance_recorded needs projects.deliverables.accept_on_behalf.', permission: 'projects.projects.update', input: CloseProjectToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.updateCloseout(ctx, project_id, dto),
            },
            {
                ...base, resource_type: 'project_closeout', name: 'projects_closeout_close', description: 'Save the closeout record (summary, lessons, outcome) and complete the project.', permission: 'projects.projects.complete', sensitive: true, input: CloseProjectToolSchema,
                handler: (ctx, { project_id, ...dto }) => this.governance.close(ctx, project_id, dto),
            },

            // --- setup: types, statuses, templates ---
            { ...base, resource_type: 'project_type', name: 'projects_types_list', description: 'Project types with project counts (include_archived=true for archived ones).', permission: 'projects.projects.read', input: IncludeArchivedSchema, handler: (ctx, a) => this.settings.listTypes(ctx, !!a.include_archived) },
            { ...base, resource_type: 'project_type', name: 'projects_types_create', description: 'Create a project type (is_default=true makes it the organization default).', permission: 'projects.settings.manage', input: CreateProjectTypeSchema, handler: (ctx, a) => this.settings.createType(ctx, a) },
            {
                ...base, resource_type: 'project_type', name: 'projects_types_update', description: 'Update a project type (is_default=true clears the flag on the others).', permission: 'projects.settings.manage', input: UpdateProjectTypeSchema,
                handler: (ctx, { id, ...dto }) => this.settings.updateType(ctx, id, dto),
            },
            { ...base, resource_type: 'project_type', name: 'projects_types_archive_toggle', description: 'Archive an active project type, or restore an archived one (toggle). Projects keep their type.', permission: 'projects.settings.manage', input: idInput, handler: (ctx, a) => this.settings.archiveType(ctx, a.id) },
            { ...base, resource_type: 'project_status', name: 'projects_statuses_list', description: 'Project statuses in order with category, color, allowed_transitions and project counts (include_archived=true for archived ones).', permission: 'projects.projects.read', input: IncludeArchivedSchema, handler: (ctx, a) => this.settings.listStatuses(ctx, !!a.include_archived) },
            { ...base, resource_type: 'project_status', name: 'projects_statuses_create', description: 'Create a project status in a fixed category; allowed_transitions lists the slugs a project may move to from it.', permission: 'projects.settings.manage', input: CreateProjectStatusSchema, handler: (ctx, a) => this.settings.createStatus(ctx, a) },
            {
                ...base, resource_type: 'project_status', name: 'projects_statuses_update', description: 'Update a project status (allowed_transitions empty = any status; is_default=true clears the flag on the others).', permission: 'projects.settings.manage', input: UpdateProjectStatusSchema,
                handler: (ctx, { id, ...dto }) => this.settings.updateStatus(ctx, id, dto),
            },
            { ...base, resource_type: 'project_status', name: 'projects_statuses_archive_toggle', description: 'Archive an active project status, or restore an archived one (toggle). The default status cannot be archived.', permission: 'projects.settings.manage', input: idInput, handler: (ctx, a) => this.settings.archiveStatus(ctx, a.id) },
            { ...base, resource_type: 'project_template', name: 'projects_templates_list', description: 'Active project templates with type, current version structure and counts (include_archived=true adds deactivated ones).', permission: 'projects.projects.read', input: IncludeArchivedSchema, handler: (ctx, a) => this.settings.listTemplates(ctx, !!a.include_archived) },
            { ...base, resource_type: 'project_template', name: 'projects_templates_get', description: 'Get one project template with its current version structure and version history.', permission: 'projects.projects.read', input: idInput, handler: (ctx, a) => this.settings.getTemplate(ctx, a.id) },
            { ...base, resource_type: 'project_template', name: 'projects_templates_create', description: 'Create a project template and its version 1 from structure (milestones with key and offset_days, workstreams, deliverables, tasks, checklists). To copy an existing project use projects_templates_create_from_project.', permission: 'projects.settings.manage', input: CreateProjectTemplateSchema, handler: (ctx, a) => this.settings.createTemplate(ctx, a) },
            {
                ...base, resource_type: 'project_template', name: 'projects_templates_update', description: 'Change a template name, description or type, or deactivate it (is_active=false). The structure changes with projects_template_versions_publish.', permission: 'projects.settings.manage', input: UpdateProjectTemplateSchema,
                handler: (ctx, { id, ...dto }) => this.settings.updateTemplate(ctx, id, dto),
            },
            {
                ...base, resource_type: 'project_template', name: 'projects_template_versions_publish', description: 'Publish a new template version from a complete structure; it becomes the current version for new projects.', permission: 'projects.settings.manage', input: PublishTemplateVersionSchema,
                handler: (ctx, { id, ...dto }) => this.settings.publishVersion(ctx, id, dto),
            },
        ]);
    }
}
