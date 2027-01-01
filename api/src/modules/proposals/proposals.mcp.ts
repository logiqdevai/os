import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, ProposalApprovalDecision, ProposalLostReason } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ProposalsService } from './proposals.service';
import { ProposalFlowService } from './proposal-flow.service';
import { ContentSchema, CreateProposalCommentSchema, CreateProposalSchema, CreateTaskFromCommentSchema, EditCommentSchema, ResolveCommentSchema, SendProposalSchema, UpdateProposalSchema } from './dto/proposal.dto';
import { LookupQuerySchema, ProposalAnalyticsQuerySchema, ProposalQuerySchema, ProposalTemplateQuerySchema, ProposalTrackingQuerySchema } from './dto/proposal-query.schema';
import { CommentQuery, CompareQuery } from './dto/proposals.dto';
import { CreateProposalApprovalRuleSchema, CreateProposalTemplateSchema, UpdateProposalApprovalRuleSchema, UpdateProposalTemplateSchema } from './dto/proposal-template.dto';
import { ProposalTemplatesService } from './proposal-templates.service';
import { ProposalTrackingService } from './proposal-tracking.service';
import { ProposalAiService } from './proposal-ai.service';
import { AiApplyProposalSchema, AiGenerateProposalSchema } from './dto/proposal-ai.dto';
import { idInput } from '@/core/mcp/mcp.schemas';
import { ProposalProjectService } from './proposal-project.service';
import { CreateProjectFromProposalSchema } from './dto/proposal-project.dto';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Same check as a second key of `@RequirePermission(a, b)` on the REST endpoint. */
function need(ctx: OrgContext, key: string) {
    if (!ctx.can(key)) throw new ForbiddenException({ message: `You need the permission ${key}.`, code: 'permission_denied', permissions: [key] });
}

/** MCP adapter — same service methods and validation as the REST endpoints. Sends, approvals and conversions are sensitive. */
@Injectable()
export class ProposalsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly proposals: ProposalsService,
        private readonly flow: ProposalFlowService,
        private readonly trackingService: ProposalTrackingService,
        private readonly ai: ProposalAiService,
        private readonly templates: ProposalTemplatesService,
        private readonly projects: ProposalProjectService,
    ) { }

    onModuleInit() {
        const base = { module: ModuleKey.PROPOSALS, resource_type: 'proposal' };
        this.registry.registerMany([
            {
                ...base,
                name: 'proposals_proposals_list',
                description: 'List proposals. Filter by status (comma separated ProposalStatus), owner=me, company_id, contact_id, deal_id, expiring_within_days, search.',
                permission: 'proposals.proposals.read',
                input: ProposalQuerySchema,
                handler: (ctx, args) => this.proposals.findAll(ctx, args),
            },
            {
                ...base,
                name: 'proposals_ai_generate',
                description: 'Draft proposal sections and line items from the CRM deal, its notes and the given notes using the organization OpenAI key (BYOK). Returns a draft only; nothing is saved or sent.',
                permission: 'proposals.ai.generate',
                input: AiGenerateProposalSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: pid, ...dto }) => this.ai.generate(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_ai_apply',
                description: 'Apply a reviewed AI draft (sections / line items) to a DRAFT version of the proposal. Also needs proposals.ai.generate. Needs human confirmation.',
                permission: 'proposals.proposals.update',
                sensitive: true,
                input: AiApplyProposalSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: pid, ...dto }) => { need(ctx, 'proposals.ai.generate'); return this.ai.apply(ctx, pid, dto); },
            },
            {
                ...base,
                name: 'proposals_tracking_read',
                description: 'Customer activity across proposals the caller can read: views, time on page, opened sections, downloads, comments, decisions, hot (3+ views in 24h) and not-opened proposals. Dates YYYY-MM-DD (default last 30 days).',
                permission: 'proposals.proposals.read',
                input: ProposalTrackingQuerySchema,
                handler: (ctx, args) => this.trackingService.tracking(ctx, args),
            },
            {
                ...base,
                name: 'proposals_proposals_get',
                description: 'Get one proposal with its versions and the content (sections, line items, payment schedule, approvals) of a version (default current).',
                permission: 'proposals.proposals.read',
                input: idInput.extend({ version_id: z.string().uuid().optional() }),
                handler: (ctx, args) => this.proposals.findOne(ctx, args.id, args.version_id),
            },
            {
                ...base,
                name: 'proposals_proposals_create',
                description: 'Create a draft proposal for a CRM company/contact/deal, optionally from a template and with initial sections and line items. With deal_id the deal line items (product, name, description, quantity, unit price, discount incl. the deal order discount, tax, recurring, sort order) are copied into the pricing unless content.line_items is given or copy_deal_line_items is false; copying needs crm.deals.read on the deal and crm.financials.read and the deal currency (the default). The result has deal_line_items_copied. Totals are computed by the server.',
                permission: 'proposals.proposals.create',
                input: CreateProposalSchema,
                handler: (ctx, args) => this.proposals.create(ctx, args),
            },
            {
                ...base,
                name: 'proposals_proposals_update_content',
                description: 'Replace sections, line items and/or the payment schedule of a DRAFT version (sent versions are locked; create a version first).',
                permission: 'proposals.proposals.update',
                input: ContentSchema.extend({ id: z.string().uuid(), version_id: z.string().uuid() }),
                handler: (ctx, { id: pid, version_id, ...content }) => this.proposals.saveContent(ctx, pid, version_id, content),
            },
            {
                ...base,
                name: 'proposals_versions_create',
                description: 'Create a new draft version from the current version (or restore from from_version_id).',
                permission: 'proposals.proposals.update',
                input: idInput.extend({ from_version_id: z.string().uuid().optional(), change_summary: z.string().max(500).optional() }),
                handler: (ctx, { id: pid, ...dto }) => this.proposals.createVersion(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_submit_for_review',
                description: 'Submit the current draft version for internal approval (approval rules decide the steps).',
                permission: 'proposals.proposals.update',
                input: idInput.extend({ version_id: z.string().uuid(), approver_membership_ids: z.array(z.string().uuid()).max(10).optional(), note: z.string().max(2000).optional() }),
                handler: (ctx, { id: pid, version_id, ...dto }) => this.flow.submitForReview(ctx, pid, version_id, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_approve',
                description: 'Decide an approval step assigned to the caller: APPROVED, REJECTED or CHANGES_REQUESTED (comment required unless approving).',
                permission: 'proposals.proposals.approve',
                sensitive: true,
                input: idInput.extend({ approval_id: z.string().uuid(), decision: z.enum([ProposalApprovalDecision.APPROVED, ProposalApprovalDecision.REJECTED, ProposalApprovalDecision.CHANGES_REQUESTED]), comment: z.string().max(4000).optional() }),
                handler: (ctx, { id: pid, approval_id, ...dto }) => this.flow.decide(ctx, pid, approval_id, dto),
            },
            {
                ...base,
                name: 'proposals_comments_create_task',
                description: 'Create a task from a proposal review comment; the task is linked to the proposal and the comment. Title defaults to the comment text, project to the proposal project. Needs tasks.tasks.create too.',
                permission: 'proposals.proposals.read',
                input: idInput.extend({ comment_id: z.string().uuid() }).merge(CreateTaskFromCommentSchema),
                handler: (ctx, { id: pid, comment_id, ...dto }) => this.flow.createTaskFromComment(ctx, pid, comment_id, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_send_preview',
                description: 'Pre-send checklist for a proposal (what blocks sending).',
                permission: 'proposals.proposals.send',
                input: idInput.extend({ version_id: z.string().uuid().optional() }),
                handler: (ctx, args) => this.flow.sendPreview(ctx, args.id, args.version_id),
            },
            {
                ...base,
                name: 'proposals_proposals_send',
                description: 'Send a proposal to the customer (locks the version, creates the public link and email deliveries). Requires human confirmation.',
                permission: 'proposals.proposals.send',
                sensitive: true,
                input: SendProposalSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id: pid, ...dto }) => this.flow.send(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_cancel',
                description: 'Cancel a proposal (the customer link stops working).',
                permission: 'proposals.proposals.cancel',
                sensitive: true,
                input: idInput,
                handler: (ctx, args) => this.proposals.cancel(ctx, args.id),
            },
            {
                ...base,
                name: 'proposals_proposals_delete',
                description: 'Move a proposal that was never sent to the Proposals trash (restorable with proposals_trash_restore until the trash period ends). A sent proposal cannot be deleted: cancel or archive it.',
                permission: 'proposals.proposals.delete',
                sensitive: true,
                input: idInput,
                handler: (ctx, args) => this.proposals.remove(ctx, args.id),
            },
            {
                ...base,
                name: 'proposals_proposals_mark_lost',
                description: 'Record that a proposal was lost, with a reason.',
                permission: 'proposals.proposals.update',
                input: idInput.extend({ lost_reason: z.nativeEnum(ProposalLostReason), note: z.string().max(2000).optional() }),
                handler: (ctx, { id: pid, ...dto }) => this.proposals.markLost(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_convert',
                description: 'Convert an accepted proposal into a draft contract (needs contracts.contracts.create too).',
                permission: 'proposals.proposals.convert',
                sensitive: true,
                input: idInput.extend({ contract_template_id: z.string().uuid().optional(), contract_type_id: z.string().uuid().optional(), contract_title: z.string().max(300).optional() }),
                handler: (ctx, { id: pid, ...dto }) => this.flow.convert(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_create_project',
                description: 'Create a delivery project from a proposal in any status (won or not). Copies title, customer, owner, branch, deal (if it has no project) and, with projects.projects.manage_budgets, the budget; links the proposal to the project. Needs projects.projects.create too.',
                permission: 'proposals.proposals.convert',
                input: idInput.merge(CreateProjectFromProposalSchema),
                handler: (ctx, { id: pid, ...dto }) => this.projects.createProject(ctx, pid, dto),
            },
            {
                ...base,
                name: 'proposals_proposals_activity',
                description: 'Customer tracking for a proposal: views, comments, decisions and deliveries.',
                permission: 'proposals.proposals.read',
                input: idInput,
                handler: (ctx, args) => this.proposals.activity(ctx, args.id),
            },
            {
                ...base,
                name: 'proposals_analytics_read',
                description: 'Proposal analytics: sent, accepted, win rate, values, monthly trend, owners, lost reasons.',
                permission: 'proposals.analytics.read',
                input: ProposalAnalyticsQuerySchema,
                handler: (ctx, args) => this.flow.analytics(ctx, args),
            },

            // --- Proposal record ---
            { ...base, name: 'proposals_proposals_summary', description: 'Proposal KPIs of the proposals the caller can read: open value and count, accepted in the last 90 days, win rate, awaiting approval, expiring within 7 days, drafts.', permission: 'proposals.proposals.read', input: z.object({}), handler: (ctx) => this.proposals.summary(ctx) },
            { ...base, name: 'proposals_form_options_lookup', description: 'Look up records to fill proposal fields: kind = companies, contacts, deals, members or projects; optional search and company_id (narrows contacts, deals, projects); limit 1-50 (default 20).', permission: 'proposals.proposals.create', any_permissions: ['proposals.proposals.update'], input: LookupQuerySchema, handler: (ctx, args) => this.proposals.lookups(ctx, args) },
            { ...base, name: 'proposals_proposals_update', description: 'Update proposal header fields (number (unique; may be changed in any status), title, currency, language, company, contact, deal, project, owner, branch, requires_contract, valid_until, reminder_days, link_access_mode). Content is changed with proposals_proposals_update_content.', permission: 'proposals.proposals.update', input: UpdateProposalSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.proposals.update(ctx, id, dto) },
            { ...base, name: 'proposals_proposals_duplicate', description: 'Copy a proposal (current version content) into a new draft proposal.', permission: 'proposals.proposals.create', input: idInput, handler: (ctx, args) => this.proposals.duplicate(ctx, args.id) },
            { ...base, name: 'proposals_proposals_archive', description: 'Archive a proposal (hidden from lists; restore with proposals_proposals_unarchive).', permission: 'proposals.proposals.archive', input: idInput, handler: (ctx, args) => this.proposals.archive(ctx, args.id) },
            { ...base, name: 'proposals_proposals_unarchive', description: 'Restore an archived proposal.', permission: 'proposals.proposals.archive', input: idInput, handler: (ctx, args) => this.proposals.archive(ctx, args.id, true) },
            { ...base, name: 'proposals_versions_compare', description: 'Compare two versions of a proposal: from = older version id, to = newer version id. Returns the changed sections, line items and totals.', permission: 'proposals.proposals.read', read_only: true, input: idInput.merge(CompareQuery), handler: (ctx, args) => this.proposals.compare(ctx, args.id, args.from, args.to) },
            { ...base, name: 'proposals_versions_review_preview', description: 'Preview the approval steps the approval rules would create for a version (before proposals_proposals_submit_for_review).', permission: 'proposals.proposals.read', input: idInput.extend({ version_id: z.string().uuid() }), handler: (ctx, args) => this.flow.evaluateRules(ctx, args.id, args.version_id) },
            { ...base, name: 'proposals_share_link_rotate', description: 'Create a new customer link for a sent proposal; the previous link stops working.', permission: 'proposals.proposals.send', sensitive: true, input: idInput, handler: (ctx, args) => this.flow.rotateLink(ctx, args.id) },
            // --- Approvals ---
            { ...base, name: 'proposals_my_approvals_list', description: 'Proposal approval steps waiting on the caller.', permission: 'proposals.proposals.approve', resource_type: 'proposal_approval', input: z.object({}), handler: (ctx) => this.flow.myApprovals(ctx) },
            { ...base, name: 'proposals_approvals_get', description: 'Get one approval step of a proposal (approver, status, decision, comment).', permission: 'proposals.proposals.read', resource_type: 'proposal_approval', input: idInput.extend({ approval_id: z.string().uuid() }), handler: (ctx, args) => this.flow.getApproval(ctx, args.id, args.approval_id) },
            // --- Comments ---
            { ...base, name: 'proposals_comments_list', description: 'List comments of a proposal; filter by version_id, section_id, resolved. Internal comments need proposals.comments.internal.read.', permission: 'proposals.proposals.read', resource_type: 'proposal_comment', input: idInput.merge(CommentQuery), handler: (ctx, { id, ...q }) => this.flow.comments(ctx, id, q) },
            { ...base, name: 'proposals_comments_create', description: 'Add a comment to a proposal (internal by default). is_internal=false replies to the customer and needs proposals.proposals.update.', permission: 'proposals.proposals.read', resource_type: 'proposal_comment', input: CreateProposalCommentSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.flow.addComment(ctx, id, dto) },
            { ...base, name: 'proposals_comments_resolve', description: 'Resolve (resolved=true) or reopen (resolved=false) a proposal comment.', permission: 'proposals.proposals.update', resource_type: 'proposal_comment', input: idInput.extend({ comment_id: z.string().uuid() }).merge(ResolveCommentSchema), handler: (ctx, args) => this.flow.updateComment(ctx, args.id, args.comment_id, { resolved: args.resolved }) },
            { ...base, name: 'proposals_comments_update', description: 'Edit the text of your own staff comment on a proposal. Comments the customer left and other people\'s comments cannot be edited (comment_not_editable).', permission: 'proposals.comments.internal.read', any_permissions: ['proposals.proposals.update'], resource_type: 'proposal_comment', input: idInput.extend({ comment_id: z.string().uuid() }).merge(EditCommentSchema), handler: (ctx, args) => this.flow.updateComment(ctx, args.id, args.comment_id, { body: args.body }) },
            // --- AI ---
            { ...base, name: 'proposals_ai_status', description: "Whether proposal AI drafting is available: the organization's AI key is configured and the caller may generate.", permission: 'proposals.ai.generate', read_only: true, input: z.object({}), handler: (ctx) => this.ai.status(ctx) },
            // --- Templates ---
            { ...base, name: 'proposals_templates_list', description: 'List proposal templates; filter by search, work_type, language, archived.', permission: 'proposals.templates.manage', any_permissions: ['proposals.proposals.create'], resource_type: 'proposal_template', input: ProposalTemplateQuerySchema, handler: (ctx, args) => this.templates.findAll(ctx, args) },
            { ...base, name: 'proposals_templates_get', description: 'Get one proposal template with its sections and defaults.', permission: 'proposals.templates.manage', any_permissions: ['proposals.proposals.create'], resource_type: 'proposal_template', input: idInput, handler: (ctx, args) => this.templates.findOne(ctx, args.id) },
            { ...base, name: 'proposals_templates_create', description: 'Create a proposal template (sections with {{variables}}, defaults, validity days, is_default).', permission: 'proposals.templates.manage', resource_type: 'proposal_template', input: CreateProposalTemplateSchema, handler: (ctx, args) => this.templates.create(ctx, args) },
            { ...base, name: 'proposals_templates_update', description: 'Update a proposal template; each save keeps a version snapshot (change_summary).', permission: 'proposals.templates.manage', resource_type: 'proposal_template', input: UpdateProposalTemplateSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.templates.update(ctx, id, dto) },
            { ...base, name: 'proposals_templates_duplicate', description: 'Copy a proposal template.', permission: 'proposals.templates.manage', resource_type: 'proposal_template', input: idInput, handler: (ctx, args) => this.templates.duplicate(ctx, args.id) },
            { ...base, name: 'proposals_templates_archive', description: 'Archive a proposal template (restore with proposals_templates_unarchive).', permission: 'proposals.templates.manage', resource_type: 'proposal_template', input: idInput, handler: (ctx, args) => this.templates.archive(ctx, args.id) },
            { ...base, name: 'proposals_templates_unarchive', description: 'Restore an archived proposal template.', permission: 'proposals.templates.manage', resource_type: 'proposal_template', input: idInput, handler: (ctx, args) => this.templates.archive(ctx, args.id, true) },
            { ...base, name: 'proposals_templates_delete', description: 'Delete a proposal template.', permission: 'proposals.templates.manage', resource_type: 'proposal_template', sensitive: true, input: idInput, handler: (ctx, args) => this.templates.remove(ctx, args.id) },
            // --- Approval rules ---
            { ...base, name: 'proposals_approval_rules_list', description: 'List proposal approval rules (conditions on totals, discount, recurring value, currency, requires_contract, and the approver steps they add).', permission: 'proposals.approval_rules.manage', resource_type: 'proposal_approval_rule', input: z.object({}), handler: (ctx) => this.templates.rules(ctx) },
            { ...base, name: 'proposals_approval_rules_create', description: 'Create a proposal approval rule: all conditions must match; steps list approver membership ids.', permission: 'proposals.approval_rules.manage', resource_type: 'proposal_approval_rule', sensitive: true, input: CreateProposalApprovalRuleSchema, handler: (ctx, args) => this.templates.createRule(ctx, args) },
            { ...base, name: 'proposals_approval_rules_update', description: 'Update a proposal approval rule.', permission: 'proposals.approval_rules.manage', resource_type: 'proposal_approval_rule', sensitive: true, input: UpdateProposalApprovalRuleSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.templates.updateRule(ctx, id, dto) },
            { ...base, name: 'proposals_approval_rules_delete', description: 'Delete a proposal approval rule.', permission: 'proposals.approval_rules.manage', resource_type: 'proposal_approval_rule', sensitive: true, input: idInput, handler: (ctx, args) => this.templates.deleteRule(ctx, args.id) },
        ]);
    }
}
