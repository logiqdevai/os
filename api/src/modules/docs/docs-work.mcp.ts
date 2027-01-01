import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { idInput } from '@/core/mcp/mcp.schemas';
import { DocsChecklistsService } from './services/checklists.service';
import { DocsFormsService } from './services/forms.service';
import { DocsPollsService } from './services/polls.service';
import { CreateChecklistSchema, ReplaceChecklistItemsSchema, SkipRunItemSchema, UpdateChecklistSchema } from './dto/checklist.dto';
import { CreateAssignmentSchema, CreateFormSchema, PublishFormSchema, ReviewSubmissionSchema, SubmitFormSchema, UpdateFormSchema } from './dto/form.dto';
import { UpdatePollSchema } from './dto/poll.dto';

const runItemInput = z.object({
    id: z.string().uuid().describe('ID of the checklist run.'),
    item_id: z.string().uuid().describe('ID of the run item (or of the checklist item it came from).'),
});

/**
 * MCP tools for Business Docs checklists, forms and polls (15 §3–§5b), next to the first ones in `docs.mcp.ts`.
 * Same services and validation as the REST controllers.
 */
@Injectable()
export class DocsWorkMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly checklists: DocsChecklistsService,
        private readonly forms: DocsFormsService,
        private readonly polls: DocsPollsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BUSINESS_DOCS;
        this.registerChecklistTools(M);
        this.registerFormTools(M);
        this.registerPollTools(M);
    }

    private registerChecklistTools(M: ModuleKey) {
        this.registry.registerMany([
            {
                name: 'docs_checklists_get', description: 'Get one checklist with its settings and its items in order (page to read, form to fill, assignee, due offset).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist', input: idInput,
                handler: (ctx, args) => this.checklists.findOne(ctx, args.id),
            },
            {
                name: 'docs_checklists_create', description: 'Create a checklist (ONBOARDING, OFFBOARDING, CLIENT_ONBOARDING, RELEASE, … or OTHER with kind_label) with optional items in order. Start runs with docs_checklists_run_start.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist', input: CreateChecklistSchema,
                handler: (ctx, args) => this.checklists.create(ctx, args),
            },
            {
                name: 'docs_checklists_update', description: 'Change the settings of a checklist (kind, name, description, department, role, team, branch, guide page, owner, auto_assign, is_active). Items are changed with docs_checklists_items_set. Runs already started are not affected.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist', input: UpdateChecklistSchema,
                handler: (ctx, { id, ...dto }) => this.checklists.update(ctx, id, dto),
            },
            {
                name: 'docs_checklists_items_set', description: 'Replace the item list of a checklist, in order. Include the id of each existing item to keep; items without id are created; items left out are deleted (refused when a run uses them). Only affects runs started afterwards.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist', input: ReplaceChecklistItemsSchema,
                handler: (ctx, args) => this.checklists.replaceItems(ctx, args.id, args.items),
            },
            {
                name: 'docs_checklists_archive', description: 'Archive and deactivate a checklist: no new runs; existing runs continue. Never purged.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist', input: idInput,
                handler: (ctx, args) => this.checklists.setArchived(ctx, args.id, true),
            },
            {
                name: 'docs_checklists_unarchive', description: 'Return an archived checklist to the list. It stays inactive until docs_checklists_update sets is_active true.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist', input: idInput,
                handler: (ctx, args) => this.checklists.setArchived(ctx, args.id, false),
            },
            {
                name: 'docs_checklist_runs_get', description: 'Get one checklist run: checklist, member, linked record and items with status (PENDING, IN_PROGRESS, COMPLETED, SKIPPED), who completed them and the page or form each points to.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist_run', input: idInput,
                handler: (ctx, args) => this.checklists.findRun(ctx, args.id),
            },
            {
                name: 'docs_checklist_runs_item_complete', description: 'Mark a run item as completed by the caller. Completing the last open required item completes the run. Allowed to checklist managers, the run member, the item assignee and the person who started the run.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist_run', input: runItemInput,
                handler: (ctx, args) => this.checklists.completeItem(ctx, args.id, args.item_id),
            },
            {
                name: 'docs_checklist_runs_item_reopen', description: 'Set a completed or skipped run item back to PENDING (a completed run goes back to IN_PROGRESS when a required item is open again).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist_run', input: runItemInput,
                handler: (ctx, args) => this.checklists.reopenItem(ctx, args.id, args.item_id),
            },
            {
                name: 'docs_checklist_runs_item_skip', description: 'Skip a run item with a reason. Skipped items count as done, so skipping the last open required item completes the run.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist_run', input: SkipRunItemSchema,
                handler: (ctx, args) => this.checklists.skipItem(ctx, args.id, args.item_id, args.reason),
            },
            {
                name: 'docs_checklist_runs_cancel', description: 'Cancel an open checklist run. Its items keep their state; a new run of the same checklist can then be started for the same member or record.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist_run', input: idInput,
                handler: (ctx, args) => this.checklists.cancelRun(ctx, args.id),
            },
        ]);
    }

    private registerFormTools(M: ModuleKey) {
        this.registry.registerMany([
            {
                name: 'docs_forms_assigned_list', description: 'The caller\'s open form assignments (PENDING, IN_PROGRESS, OVERDUE) with due date, message and form. Fill one with docs_forms_fill_get and docs_forms_submit.',
                permission: 'docs.pages.read', module: M, resource_type: 'form_assignment', input: z.object({}),
                handler: (ctx) => this.forms.myAssignments(ctx),
            },
            {
                name: 'docs_forms_get', description: 'Get a form with its draft fields_schema, settings, published versions, response and assignment counts.',
                permission: 'docs.forms.read', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.findOne(ctx, args.id),
            },
            {
                name: 'docs_forms_create', description: 'Create a form in DRAFT (survey, request, check-in …) with its fields and settings. Respondents see it only after docs_forms_publish.',
                permission: 'docs.forms.create', module: M, resource_type: 'custom_form', input: CreateFormSchema,
                handler: (ctx, args) => this.forms.create(ctx, args),
            },
            {
                name: 'docs_forms_update', description: 'Update the draft fields and settings of a form. Field changes reach respondents only after docs_forms_publish. is_anonymous is locked after the first response.',
                permission: 'docs.forms.update', module: M, resource_type: 'custom_form', input: UpdateFormSchema,
                handler: (ctx, { id, ...dto }) => this.forms.update(ctx, id, dto),
            },
            {
                name: 'docs_forms_publish', description: 'Publish the current draft of a form as a new version and start accepting responses (within opens_at / closes_at). A published anonymous form is also on its public link.',
                permission: 'docs.forms.update', module: M, resource_type: 'custom_form', input: PublishFormSchema,
                handler: (ctx, args) => this.forms.publish(ctx, args.id, args.change_summary),
            },
            {
                name: 'docs_forms_close', description: 'Close a form: it stops accepting responses (also on the public link). Responses and assignments are kept. Reopen with docs_forms_reopen.',
                permission: 'docs.forms.update', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.setStatus(ctx, args.id, 'CLOSED'),
            },
            {
                name: 'docs_forms_reopen', description: 'Reopen a closed form so it accepts responses again with its latest published version.',
                permission: 'docs.forms.update', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.setStatus(ctx, args.id, 'PUBLISHED'),
            },
            {
                name: 'docs_forms_archive', description: 'Archive a form: it stops accepting responses, leaves the form list and cannot be edited. Never purged; responses are kept.',
                permission: 'docs.forms.archive', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.setStatus(ctx, args.id, 'ARCHIVED'),
            },
            {
                name: 'docs_forms_unarchive', description: 'Bring an archived form back: as CLOSED when it was published before, otherwise as DRAFT.',
                permission: 'docs.forms.archive', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.setStatus(ctx, args.id, 'DRAFT'),
            },
            {
                name: 'docs_forms_delete', description: 'Move a form with its responses, versions and assignments to the Docs trash (restorable with docs_trash_restore until the trash period ends).',
                permission: 'docs.forms.delete', module: M, resource_type: 'custom_form', sensitive: true, input: idInput,
                handler: (ctx, args) => this.forms.remove(ctx, args.id),
            },
            {
                name: 'docs_forms_assignments_list', description: 'Every assignment of a form (also cancelled ones) with target, due date, message, recipient and submitted counts.',
                permission: 'docs.forms.read', module: M, resource_type: 'form_assignment', input: idInput,
                handler: (ctx, args) => this.forms.assignments(ctx, args.id),
            },
            {
                name: 'docs_forms_recipients_list', description: 'People a form is assigned to through active assignments, with status (PENDING, IN_PROGRESS, SUBMITTED, OVERDUE, CANCELLED) and submitted_at.',
                permission: 'docs.forms.read', module: M, resource_type: 'form_assignment', input: idInput,
                handler: (ctx, args) => this.forms.recipients(ctx, args.id),
            },
            {
                name: 'docs_forms_assignments_create', description: 'Ask people to fill in a published form: one member, every active member of a team, department or branch, or the whole ORGANIZATION; optional due_at and message. Find ids with docs_directory_search.',
                permission: 'docs.forms.assign', module: M, resource_type: 'form_assignment', input: CreateAssignmentSchema,
                handler: (ctx, { id, ...dto }) => this.forms.assign(ctx, id, dto),
            },
            {
                name: 'docs_forms_assignments_cancel', description: 'Cancel a form assignment: recipients who have not submitted stop seeing the form. Responses already given are kept.',
                permission: 'docs.forms.assign', module: M, resource_type: 'form_assignment', input: z.object({ id: z.string().uuid().describe('ID of the form.'), assignment_id: z.string().uuid() }),
                handler: (ctx, args) => this.forms.cancelAssignment(ctx, args.id, args.assignment_id),
            },
            {
                name: 'docs_forms_fill_get', description: 'The latest published version of a form to fill in: fields, settings and already_submitted. Available to members it is assigned to and holders of docs.forms.read.',
                permission: 'docs.pages.read', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.forFilling(ctx, args.id),
            },
            {
                name: 'docs_forms_submit', description: 'Submit the caller\'s answers to a form, keyed by field key (fields from docs_forms_fill_get). Completes the caller\'s open assignments of the form.',
                permission: 'docs.pages.read', module: M, resource_type: 'form_submission', input: SubmitFormSchema,
                handler: (ctx, args) => this.forms.submit(ctx, args.id, args.answers),
            },
            {
                name: 'docs_forms_responses_review', description: 'Set the review status of a form response to UNDER_REVIEW, REVIEWED or REJECTED with optional notes. When the form lists reviewers, only they and the owner can review.',
                permission: 'docs.forms.review', module: M, resource_type: 'form_submission', sensitive: true, input: ReviewSubmissionSchema,
                handler: (ctx, { id, submission_id, ...dto }) => this.forms.review(ctx, id, submission_id, dto),
            },
            {
                name: 'docs_forms_responses_export', description: 'Export all non-draft responses of a form as CSV text ({ filename, content }). Anonymous forms need docs.forms.anonymous_responses.read. Recorded in the audit log.',
                permission: 'docs.forms.export', module: M, resource_type: 'custom_form', sensitive: true, read_only: true, input: idInput,
                handler: (ctx, args) => this.forms.exportCsv(ctx, args.id),
            },
        ]);
    }

    private registerPollTools(M: ModuleKey) {
        this.registry.registerMany([
            {
                name: 'docs_polls_update', description: 'Change the question, description, settings or options of a poll (its owner or docs.polls.update). options replaces the list: keep ids of existing options. is_anonymous and allow_multiple are locked after the first vote.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: UpdatePollSchema,
                handler: (ctx, { id, ...dto }) => this.polls.update(ctx, id, dto),
            },
            {
                name: 'docs_polls_reopen', description: 'Reopen a closed poll so members can vote again (its owner or docs.polls.update). A passed closes_at is cleared.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: idInput,
                handler: (ctx, args) => this.polls.setClosed(ctx, args.id, false),
            },
            {
                name: 'docs_polls_archive', description: 'Archive a poll (closes it if open); it leaves the poll list but can be unarchived. Its owner or docs.polls.update.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: idInput,
                handler: (ctx, args) => this.polls.setArchived(ctx, args.id, true),
            },
            {
                name: 'docs_polls_unarchive', description: 'Return an archived poll to the poll list. It stays closed; reopen it with docs_polls_reopen.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: idInput,
                handler: (ctx, args) => this.polls.setArchived(ctx, args.id, false),
            },
            {
                name: 'docs_polls_delete', description: 'Move a poll with its votes to the Docs trash (its owner or docs.polls.delete). Restorable with docs_trash_restore until the trash period ends.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', sensitive: true, input: idInput,
                handler: (ctx, args) => this.polls.remove(ctx, args.id),
            },
            {
                name: 'docs_polls_results_export', description: 'Export poll results as CSV text ({ filename, content }): vote count per option and, for named polls, one row per vote with voter email. Recorded in the audit log.',
                permission: 'docs.polls.export', module: M, resource_type: 'wiki_poll', sensitive: true, read_only: true, input: idInput,
                handler: (ctx, args) => this.polls.exportCsv(ctx, args.id),
            },
        ]);
    }
}
