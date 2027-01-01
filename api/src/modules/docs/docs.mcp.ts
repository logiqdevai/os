import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { DocsPagesService } from './services/pages.service';
import { DocsSpacesService } from './services/spaces.service';
import { DocsChecklistsService } from './services/checklists.service';
import { DocsFormsService } from './services/forms.service';
import { DocsPollsService } from './services/polls.service';
import { CreatePollSchema, PollQuerySchema, VotePollSchema } from './dto/poll.dto';
import {
    AddPageLinkSchema, AnalyticsQuerySchema, CreateCommentSchema, CreatePageSchema, DuplicatePageSchema, MarkReviewedSchema, MovePageSchema, PageQuerySchema, ReplaceContentSchema,
    RequireAckSchema, SearchQuerySchema, SetPagePermissionsSchema, TrashQuerySchema, UpdateCommentSchema, UpdatePageSchema,
} from './dto/page.dto';
import { CreateSpaceSchema, SpaceMemberSchema, SpaceQuerySchema, UpdateSpaceSchema } from './dto/space.dto';
import { ChecklistQuerySchema, RunQuerySchema, StartChecklistRunSchema } from './dto/checklist.dto';
import { FormQuerySchema, SubmissionQuerySchema } from './dto/form.dto';
import { AskDocsSchema } from './dto/ai-transfer.dto';
import { DocsAiService } from './services/docs-ai.service';
import { DocsTemplatesService } from './services/templates.service';
import { DocsTransferService } from './services/docs-transfer.service';
import { CreateTemplateSchema, TemplateFromPageSchema, TemplateQuerySchema, UpdateTemplateSchema } from './dto/template.dto';
import { idInput } from '@/core/mcp/mcp.schemas';

const commentInput = z.object({ id: z.string().uuid().describe('ID of the page.'), comment_id: z.string().uuid() });

/** Second key of a REST endpoint with `@RequirePermission(a, b)`: checked like the guard does. */
function requireKey(ctx: OrgContext, key: string) {
    if (!ctx.can(key)) throw new ForbiddenException({ code: 'permission_denied', message: `You need the permission ${key}.`, permission: key });
}

/**
 * MCP tools for Business Docs (15 §10) — pages, spaces, templates, AI and import/export jobs, plus the first checklist,
 * form and poll tools. The rest of checklists, forms and polls are in `docs-work.mcp.ts`. Same services and validation
 * as the REST controllers.
 */
@Injectable()
export class DocsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly pages: DocsPagesService,
        private readonly spaces: DocsSpacesService,
        private readonly checklists: DocsChecklistsService,
        private readonly forms: DocsFormsService,
        private readonly polls: DocsPollsService,
        private readonly ai: DocsAiService,
        private readonly templates: DocsTemplatesService,
        private readonly transfer: DocsTransferService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BUSINESS_DOCS;
        this.registry.registerMany([
            {
                name: 'docs_ai_ask', description: 'Ask a question about the company wiki (policies, processes, playbooks, how we work). Passages are retrieved by meaning (semantic search, any wording) from pages the caller can read, and the answer cites them ([1], [2] …); without an AI connection returns the best matching passages.',
                permission: 'docs.ai.query', module: M, resource_type: 'wiki_page', input: AskDocsSchema, read_only: true,
                handler: (ctx, args) => this.ai.ask(ctx, args),
            },
            {
                name: 'docs_pages_search', description: 'Search internal wiki pages by meaning (semantic, default) or exact words (mode keyword). Phrase q as a question or topic; returns pages with the best matching passage and score; only pages the caller may read. Falls back to keyword search without an OpenAI connection (result mode says which ran).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: SearchQuerySchema,
                handler: (ctx, args) => this.pages.search(ctx, args),
            },
            {
                name: 'docs_pages_list', description: 'List wiki pages, filtered by space, parent (use "root"), page type, owner or review state.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: PageQuerySchema,
                handler: (ctx, args) => this.pages.findAll(ctx, args),
            },
            {
                name: 'docs_pages_get', description: 'Get one wiki page with its markdown content, breadcrumbs and child pages.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.findOne(ctx, args.id),
            },
            {
                name: 'docs_pages_create', description: 'Create a wiki page (markdown content) in a space, optionally under a parent page or from a template.',
                permission: 'docs.pages.create', module: M, resource_type: 'wiki_page', input: CreatePageSchema,
                handler: (ctx, args) => this.pages.create(ctx, args),
            },
            {
                name: 'docs_pages_update', description: 'Update the title, icon, cover or markdown content of a wiki page; every edit is live and creates a new version.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', input: UpdatePageSchema,
                handler: (ctx, { id: pageId, ...dto }) => this.pages.update(ctx, pageId, dto),
            },
            {
                name: 'docs_pages_reacknowledge', description: 'Ask readers to confirm a required-reading page again (the current version becomes the one to acknowledge).',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.requestReacknowledge(ctx, args.id),
            },
            {
                name: 'docs_pages_archive', description: 'Archive a wiki page.',
                permission: 'docs.pages.archive', module: M, resource_type: 'wiki_page', sensitive: true, input: idInput,
                handler: (ctx, args) => this.pages.setArchived(ctx, args.id, true),
            },
            {
                name: 'docs_pages_unarchive', description: 'Unarchive a wiki page: it is editable again and back in the space tree.',
                permission: 'docs.pages.archive', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.setArchived(ctx, args.id, false),
            },
            {
                name: 'docs_pages_replace_content', description: 'Edit part of a page by exact text search-and-replace (Notion "update_content"). Each old_str must match exactly once unless replace_all. Prefer this over docs_pages_update for small edits.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', input: ReplaceContentSchema,
                handler: (ctx, args) => this.pages.replaceContent(ctx, args.id, args.edits, args.change_summary),
            },
            {
                name: 'docs_pages_move', description: 'Move a page under another parent page, to the top level of a space (parent_page_id null) or to another space; optional sort_order.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', input: MovePageSchema,
                handler: (ctx, { id: pageId, ...dto }) => this.pages.move(ctx, pageId, dto),
            },
            {
                name: 'docs_pages_duplicate', description: 'Duplicate a page, optionally with all its sub-pages, next to the original or under another parent/space.',
                permission: 'docs.pages.create', module: M, resource_type: 'wiki_page', input: DuplicatePageSchema,
                handler: (ctx, { id: pageId, ...dto }) => this.pages.duplicate(ctx, pageId, dto),
            },
            {
                name: 'docs_pages_trash', description: 'Move a page and its sub-pages to the trash (restorable).',
                permission: 'docs.pages.archive', module: M, resource_type: 'wiki_page', sensitive: true, input: idInput,
                handler: (ctx, args) => this.pages.trash(ctx, args.id),
            },
            {
                name: 'docs_pages_restore', description: 'Restore a page from the trash.',
                permission: 'docs.pages.archive', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.restore(ctx, args.id),
            },
            {
                name: 'docs_pages_favorite', description: "Add or remove a page from the caller's favorites (sidebar).",
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: z.object({ id: z.string().uuid(), favorite: z.boolean() }),
                handler: (ctx, args) => this.pages.setFavorite(ctx, args.id, args.favorite),
            },
            {
                name: 'docs_pages_comments_list', description: 'List the comments (threads, resolved state, block anchors) of a page.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', input: idInput,
                handler: (ctx, args) => this.pages.comments(ctx, args.id),
            },
            {
                name: 'docs_pages_comments_create', description: 'Comment on a page, reply to a thread (parent_comment_id) or anchor to a block (block_id); mention members by id.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', input: CreateCommentSchema,
                handler: (ctx, { id: pageId, ...dto }) => this.pages.addComment(ctx, pageId, dto),
            },
            {
                name: 'docs_pages_versions_list', description: 'Version history of a page (page history).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_version', input: idInput,
                handler: (ctx, args) => this.pages.versions(ctx, args.id),
            },
            {
                name: 'docs_pages_version_restore', description: 'Restore an earlier version of a page (creates a new version).',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page_version', input: z.object({ id: z.string().uuid(), version: z.number().int().min(1) }),
                handler: (ctx, args) => this.pages.restoreVersion(ctx, args.id, args.version),
            },
            {
                name: 'docs_pages_links_list', description: 'Backlinks and record links of a page.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_link', input: idInput,
                handler: (ctx, args) => this.pages.links(ctx, args.id),
            },
            {
                name: 'docs_spaces_list', description: 'List wiki spaces the caller can read.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', input: SpaceQuerySchema,
                handler: (ctx, args) => this.spaces.findAll(ctx, args),
            },
            {
                name: 'docs_spaces_members_list', description: 'List who has access to a space: members, teams (user groups), branches and roles, with their level.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', input: idInput,
                handler: (ctx, args) => this.spaces.listMembers(ctx, args.id),
            },
            {
                name: 'docs_spaces_members_set', description: 'Give a member, team (group of users), branch or role access to a space (VIEW, COMMENT, EDIT, MANAGE) or change their level. Needs MANAGE on the space.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', sensitive: true, input: SpaceMemberSchema,
                handler: (ctx, { id: spaceId, ...dto }) => this.spaces.upsertMember(ctx, spaceId, dto),
            },
            {
                name: 'docs_spaces_members_remove', description: 'Remove an access entry (member, team, branch or role) from a space.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', sensitive: true, input: z.object({ id: z.string().uuid(), member_id: z.string().uuid() }),
                handler: (ctx, args) => this.spaces.removeMember(ctx, args.id, args.member_id),
            },
            {
                name: 'docs_spaces_tree', description: 'Page tree (flat list with parent ids) of a space, by id or slug.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', input: z.object({ space: z.string().min(1) }),
                handler: (ctx, args) => this.pages.tree(ctx, args.space),
            },
            {
                name: 'docs_templates_list', description: 'Browse the page template gallery: built-in templates and the templates of this organization. Filter by category (COMPANY, PROJECTS, MEETINGS, ENGINEERING, PRODUCT, OPERATIONS, PEOPLE, SALES, MARKETING, PERSONAL, OTHER), featured, source ("system" | "organization") or search. Use a template id with docs_pages_create (template_id).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_template', input: TemplateQuerySchema,
                handler: (ctx, args) => this.templates.findAll(ctx, args),
            },
            {
                name: 'docs_templates_get', description: 'Get one page template with its Markdown content.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_template', input: idInput,
                handler: (ctx, args) => this.templates.findOne(ctx, args.id),
            },
            {
                name: 'docs_templates_create_from_page', description: 'Save an existing page as an organization template ("Save as template"), e.g. after importing a Notion template. Name defaults to the page title.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: TemplateFromPageSchema,
                handler: (ctx, args) => this.templates.createFromPage(ctx, args),
            },
            {
                name: 'docs_checklists_list', description: 'List checklists: onboarding, offboarding, client onboarding, project kickoff / closeout, release, quality check, compliance, security review, maintenance, training, event or other (kind_label).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist', input: ChecklistQuerySchema,
                handler: (ctx, args) => this.checklists.findAll(ctx, args),
            },
            {
                name: 'docs_checklists_run_start', description: 'Start a checklist run for a member (the new hire, leaver or release owner), for a record (the customer of a client onboarding, the project of a kickoff or release, a deal, a contact or a contract), or both. Employee onboarding / offboarding need a member. Linking a record needs read permission on its type.',
                permission: 'docs.checklists.manage', module: M, resource_type: 'wiki_checklist_run', input: StartChecklistRunSchema,
                handler: (ctx, args) => this.checklists.startRun(ctx, args.checklist_id, { subject_membership_id: args.subject_membership_id, entity_type: args.entity_type, entity_id: args.entity_id, due_at: args.due_at }),
            },
            {
                name: 'docs_checklist_runs_list', description: 'List checklist runs with progress. Filter by status, checklist_id, kind, member (subject_id) or record (entity_type + entity_id, e.g. every run for one project or customer). Without docs.checklists.manage (or with mine=true) only runs you are the member of, started, or have an item in.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_checklist_run', input: RunQuerySchema,
                handler: (ctx, args) => this.checklists.findRuns(ctx, args),
            },
            {
                name: 'docs_polls_list', description: 'List polls with their options and the results you may see. Filter by status (OPEN / CLOSED), mine, space_id, search.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: PollQuerySchema,
                handler: (ctx, args) => this.polls.findAll(ctx, args),
            },
            {
                name: 'docs_polls_get', description: 'Get one poll: question, options with ids, vote counts (when visible to you), voters on named polls, your own vote.',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: idInput,
                handler: (ctx, args) => this.polls.findOne(ctx, args.id),
            },
            {
                name: 'docs_polls_create', description: 'Create a poll: a question with 2–20 options, single or multiple choice, optional anonymous voting, results visibility (ALWAYS / AFTER_VOTE / AFTER_CLOSE) and closing time. Share it in a message as a WIKI_POLL record.',
                permission: 'docs.polls.create', module: M, resource_type: 'wiki_poll', input: CreatePollSchema,
                handler: (ctx, args) => this.polls.create(ctx, args),
            },
            {
                name: 'docs_polls_vote', description: 'Vote on a poll with option ids (one for single choice). An empty list takes your vote back when vote changes are allowed.',
                permission: 'docs.polls.vote', module: M, resource_type: 'wiki_poll', input: VotePollSchema,
                handler: (ctx, args) => this.polls.vote(ctx, args.id, args.option_ids),
            },
            {
                name: 'docs_polls_close', description: 'Close a poll so no more votes are accepted (its owner or docs.polls.update).',
                permission: 'docs.polls.read', module: M, resource_type: 'wiki_poll', input: idInput,
                handler: (ctx, args) => this.polls.setClosed(ctx, args.id, true),
            },
            {
                name: 'docs_forms_list', description: 'List custom forms (surveys, requests, check-ins).',
                permission: 'docs.forms.read', module: M, resource_type: 'custom_form', input: FormQuerySchema,
                handler: (ctx, args) => this.forms.findAll(ctx, args),
            },
            {
                name: 'docs_forms_responses_list', description: 'List responses of a form (anonymous forms need docs.forms.anonymous_responses.read).',
                permission: 'docs.forms.read', module: M, resource_type: 'form_submission', input: SubmissionQuerySchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: formId, ...query }) => this.forms.submissions(ctx, formId, query),
            },
            {
                name: 'docs_forms_summary', description: 'Per-question summary of a form\'s responses.',
                permission: 'docs.forms.read', module: M, resource_type: 'custom_form', input: idInput,
                handler: (ctx, args) => this.forms.summary(ctx, args.id),
            },
        ]);
        this.registerPageTools(M);
        this.registerSpaceTools(M);
    }

    /** Pages: home, trash/archive list, analytics, versions, permissions, comments, acknowledgements, reviews, links. */
    private registerPageTools(M: ModuleKey) {
        this.registry.registerMany([
            {
                name: 'docs_home_get', description: 'Docs start page of the caller: favorites, recently viewed and recently updated pages, required reading still to acknowledge, pages due for review, and spaces with page counts.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: z.object({}),
                handler: (ctx) => this.pages.home(ctx),
            },
            {
                name: 'docs_pages_trashed_list', description: 'List pages in the Docs trash (tab "deleted", default) or archived pages (tab "archived"), filtered by space_id or title search. Restore trashed pages with docs_pages_restore, archived ones with docs_pages_unarchive.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: TrashQuerySchema,
                handler: (ctx, args) => this.pages.trashList(ctx, args),
            },
            {
                name: 'docs_analytics_read', description: 'Docs content health and reader analytics over the last `days` days (default 30), optionally within one space: page counts per type, overdue reviews, views and top pages, top and zero-result searches, acknowledgements.',
                permission: 'docs.analytics.read', module: M, resource_type: 'wiki_page', input: AnalyticsQuerySchema,
                handler: (ctx, args) => this.pages.analytics(ctx, args),
            },
            {
                name: 'docs_pages_attachment_url', description: 'Short-lived signed URL of an image, file or the cover of a page (document_id from an attachment:<document_id> reference in the body or the page cover_document_id).',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: z.object({ id: z.string().uuid(), document_id: z.string().uuid() }),
                handler: (ctx, args) => this.pages.attachmentUrl(ctx, args.id, args.document_id),
            },
            {
                name: 'docs_pages_version_get', description: 'One version of a page with its title and Markdown content as they were then. Version numbers come from docs_pages_versions_list.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_version', input: z.object({ id: z.string().uuid(), version: z.number().int().min(1) }),
                handler: (ctx, args) => this.pages.version(ctx, args.id, args.version),
            },
            {
                name: 'docs_pages_permissions_get', description: 'Visibility, customer visibility, the caller\'s level and the grants (member, team, department, branch or role, with level and inherit) of a page.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.permissions(ctx, args.id),
            },
            {
                name: 'docs_pages_permissions_set', description: 'Set the visibility of a page and replace all its grants (VIEW, COMMENT, EDIT, MANAGE; inherit to sub-pages by default). Needs MANAGE on the page. Read the current ones with docs_pages_permissions_get first.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', sensitive: true, input: SetPagePermissionsSchema,
                handler: (ctx, { id, ...dto }) => this.pages.setPermissions(ctx, id, dto),
            },
            {
                name: 'docs_pages_comments_update', description: 'Replace the text of a page comment the caller wrote.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', input: UpdateCommentSchema,
                handler: (ctx, args) => this.pages.updateComment(ctx, args.id, args.comment_id, args.body),
            },
            {
                name: 'docs_pages_comments_resolve', description: 'Mark a page comment thread as resolved. Reopen it with docs_pages_comments_reopen.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', input: commentInput,
                handler: (ctx, args) => this.pages.resolveComment(ctx, args.id, args.comment_id, true),
            },
            {
                name: 'docs_pages_comments_reopen', description: 'Reopen a resolved page comment thread.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', input: commentInput,
                handler: (ctx, args) => this.pages.resolveComment(ctx, args.id, args.comment_id, false),
            },
            {
                name: 'docs_pages_comments_delete', description: 'Delete a page comment: your own, or anyone\'s with MANAGE on the page. Replies are kept.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page_comment', sensitive: true, input: commentInput,
                handler: (ctx, args) => this.pages.deleteComment(ctx, args.id, args.comment_id),
            },
            {
                name: 'docs_pages_acknowledge', description: 'Confirm that the caller read the current version of a page (required reading). Also completes the checklist run item that asked for it.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.acknowledge(ctx, args.id),
            },
            {
                name: 'docs_pages_acknowledgements_list', description: 'Who was asked to acknowledge a page and who did (is_current = acknowledged the version readers must confirm), with totals.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: idInput,
                handler: (ctx, args) => this.pages.acknowledgements(ctx, args.id),
            },
            {
                name: 'docs_pages_acknowledgements_request', description: 'Ask members to confirm they read a page, optionally by required_by. Turns on required reading for the page; members already asked are skipped. Use docs_pages_reacknowledge after a significant change.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page', input: RequireAckSchema,
                handler: (ctx, { id, ...dto }) => this.pages.requireAcknowledgement(ctx, id, dto),
            },
            {
                name: 'docs_pages_review', description: 'Record a content review of a page: sets last_reviewed_at and schedules the next review from its review interval. Optional notes go to the audit log. Owner and reviewers can always do this.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_page', input: MarkReviewedSchema,
                handler: (ctx, { id, ...dto }) => this.pages.markReviewed(ctx, id, dto),
            },
            {
                name: 'docs_pages_links_add', description: 'Link a platform record (entity_type + entity_id, e.g. CRM_COMPANY, PROJECT) to a page with an optional label. Linking the same record again only updates the label.',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page_link', input: AddPageLinkSchema,
                handler: (ctx, { id, ...dto }) => this.pages.addLink(ctx, id, dto),
            },
            {
                name: 'docs_pages_links_remove', description: 'Remove a record link from a page (link_id from the outgoing list of docs_pages_links_list).',
                permission: 'docs.pages.update', module: M, resource_type: 'wiki_page_link', input: z.object({ id: z.string().uuid(), link_id: z.string().uuid() }),
                handler: (ctx, args) => this.pages.removeLink(ctx, args.id, args.link_id),
            },
        ]);
    }

    /** Spaces, templates, the people directory, AI index and import/export jobs. */
    private registerSpaceTools(M: ModuleKey) {
        this.registry.registerMany([
            {
                name: 'docs_spaces_get', description: 'Get one space by id or slug: owner, team, branch, department, project, access entries and the caller\'s level.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_space', input: z.object({ id: z.string().min(1).describe('ID (UUID) or slug of the space.') }),
                handler: (ctx, args) => this.spaces.findOne(ctx, args.id),
            },
            {
                name: 'docs_spaces_create', description: 'Create a space (top-level container for pages). The caller becomes owner and a MANAGE member unless set otherwise; is_private limits it to its members; default_visibility applies to new pages.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', input: CreateSpaceSchema,
                handler: (ctx, args) => this.spaces.create(ctx, args),
            },
            {
                name: 'docs_spaces_update', description: 'Change the settings of a space (name, description, icon, color, kind, team, branch, department, project, owner, default visibility, privacy, customer visibility, sort order). Change access with docs_spaces_members_set / _remove.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', input: UpdateSpaceSchema,
                handler: (ctx, { id, ...dto }) => this.spaces.update(ctx, id, dto),
            },
            {
                name: 'docs_spaces_archive', description: 'Archive a space: it leaves the default space list; its pages stay readable. Never purged.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', input: idInput,
                handler: (ctx, args) => this.spaces.setArchived(ctx, args.id, true),
            },
            {
                name: 'docs_spaces_unarchive', description: 'Bring an archived space back into the space list.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', input: idInput,
                handler: (ctx, args) => this.spaces.setArchived(ctx, args.id, false),
            },
            {
                name: 'docs_spaces_trash', description: 'Move a space and every page in it to the Docs trash (restorable with docs_spaces_restore until the trash period ends). Also needs docs.pages.delete.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', sensitive: true, input: idInput,
                handler: (ctx, args) => {
                    requireKey(ctx, 'docs.pages.delete');
                    return this.spaces.trash(ctx, args.id);
                },
            },
            {
                name: 'docs_spaces_restore', description: 'Restore a trashed space with the pages that were trashed with it.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_space', input: idInput,
                handler: (ctx, args) => this.spaces.restore(ctx, args.id),
            },
            {
                name: 'docs_directory_search', description: 'Look up active members, teams and branches (up to 50 each) to pick space members, page grants, form assignees or checklist subjects. search matches names and emails.',
                permission: 'docs.spaces.manage', any_permissions: ['docs.pages.update', 'docs.checklists.manage', 'docs.forms.assign'], module: M, resource_type: 'wiki_space',
                input: z.object({ search: z.string().max(200).optional() }),
                handler: (ctx, args) => this.spaces.directory(ctx, args.search),
            },
            {
                name: 'docs_templates_create', description: 'Create an organization page template (name, Markdown body, page type, category, icon, review interval; space_id offers it in one space only). Use its id as template_id in docs_pages_create.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: CreateTemplateSchema,
                handler: (ctx, args) => this.templates.create(ctx, args),
            },
            {
                name: 'docs_templates_update', description: 'Update an organization template. Pages already created from it do not change. Built-in templates are read-only: duplicate them first with docs_templates_duplicate.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: UpdateTemplateSchema,
                handler: (ctx, { id, ...dto }) => this.templates.update(ctx, id, dto),
            },
            {
                name: 'docs_templates_duplicate', description: 'Copy a built-in or organization template into a new organization template "<name> (copy)" to customise it.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: idInput,
                handler: (ctx, args) => this.templates.duplicate(ctx, args.id),
            },
            {
                name: 'docs_templates_archive', description: 'Archive an organization template: it leaves the gallery and cannot be used for new pages until unarchived.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: idInput,
                handler: (ctx, args) => this.templates.setArchived(ctx, args.id, true),
            },
            {
                name: 'docs_templates_unarchive', description: 'Return an archived organization template to the gallery.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page_template', input: idInput,
                handler: (ctx, args) => this.templates.setArchived(ctx, args.id, false),
            },
            {
                name: 'docs_ai_index_status', description: 'Status of the Docs AI index: whether an AI connection is configured, mode (semantic or keyword), indexed pages, chunks, embedded chunks and last indexed time.',
                permission: 'docs.ai.query', module: M, resource_type: 'wiki_page', read_only: true, input: z.object({}),
                handler: (ctx) => this.ai.status(ctx),
            },
            {
                name: 'docs_ai_index_rebuild', description: 'Re-index the pages the caller can read (up to 2,000) for docs_ai_ask, embedding changed chunks with the organization\'s AI connection. Use after connecting an AI provider.',
                permission: 'docs.spaces.manage', module: M, resource_type: 'wiki_page', input: z.object({}),
                handler: (ctx) => this.ai.reindex(ctx),
            },
            {
                name: 'docs_transfers_list', description: 'The 20 most recent Markdown import and export jobs (kind, format, status, page and warning counts, errors). Only your own jobs unless you hold docs.spaces.manage.',
                permission: 'docs.pages.read', module: M, resource_type: 'wiki_transfer_job', input: z.object({}),
                handler: (ctx) => this.transfer.jobs(ctx),
            },
        ]);
    }
}
