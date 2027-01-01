import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { streamable } from '@/modules/files/utils/streamable.utils';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ProposalsService } from './proposals.service';
import { ProposalFlowService } from './proposal-flow.service';
import { ProposalPdfService } from './proposal-pdf.service';
import {
    ApprovalDecisionDto, ConvertProposalDto, CreateProposalCommentDto, CreateTaskFromCommentDto, CreateTaskFromCommentSchema, CreateProposalDto, CreateVersionDto, MarkLostDto, SaveProposalContentDto, SendProposalDto, SubmitForReviewDto, UpdateProposalCommentDto, UpdateProposalDto,
} from './dto/proposal.dto';
import { LookupQuery, LookupQuerySchema, ProposalAnalyticsQuery, ProposalAnalyticsQuerySchema, ProposalQuery, ProposalQuerySchema, ProposalTrackingQuery, ProposalTrackingQuerySchema } from './dto/proposal-query.schema';
import { ProposalTrackingService } from './proposal-tracking.service';
import { ProposalAiService } from './proposal-ai.service';
import { ProposalProjectService } from './proposal-project.service';
import { CreateProjectFromProposalDto, CreateProjectFromProposalSchema } from './dto/proposal-project.dto';
import { AiApplyProposalDto, AiApplyProposalSchema, AiGenerateProposalDto, AiGenerateProposalSchema } from './dto/proposal-ai.dto';
import { VersionQuery, CompareQuery, CommentQuery } from './dto/proposals.dto';

const ID_PARAM = { name: 'id', description: 'ID of the proposal (UUID).' };
const VERSION_PARAM = { name: 'versionId', description: 'ID of the proposal version (UUID). It must belong to the proposal.' };

@ApiTags('Proposals')
@ApiBearerAuth()
@Controller('proposals')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProposalsController {
    constructor(
        private readonly proposals: ProposalsService,
        private readonly flow: ProposalFlowService,
        private readonly pdf: ProposalPdfService,
        private readonly trackingService: ProposalTrackingService,
        private readonly ai: ProposalAiService,
        private readonly projects: ProposalProjectService,
    ) { }

    // --- Collection ----------------------------------------------------------------------------

    @Get()
    @RequirePermission('proposals.proposals.read')
    @ApiOperation({
        summary: 'List proposals',
        description: [
            'Returns a paginated list of proposals. `search` matches title, number, customer company name and contact name. Filter by `status` (comma-separated), `owner=me` or `owner_membership_id`, `company_id`, `contact_id`, `deal_id`, `project_id` or `expiring_within_days` (live proposals whose `valid_until` falls within N days; combined with `status` both must match). Archived proposals are excluded unless `archived=true`, which returns only archived ones.',
            '',
            'Sort with `order_by` on `created_at` (default), `updated_at`, `number`, `title`, `gross_total`, `valid_until`, `sent_at` or `status`. Each item includes the company, contact, deal, owner, current version and sent version. Proposals whose validity date has passed are marked `EXPIRED` before the list is built.',
            '',
            '**Visibility.** With organization-wide access you see every proposal; otherwise you see proposals you own plus those in your branches, customers, projects or explicitly shared with you.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProposalQuerySchema)) query: ProposalQuery) {
        return this.proposals.findAll(ctx, query);
    }

    @Get('summary')
    @RequirePermission('proposals.proposals.read')
    @ApiOperation({
        summary: 'Get proposal KPIs',
        description: 'Returns headline numbers over the non-archived proposals you can see: `open_value` and `open_count` (sent, viewed or changes requested), `accepted_90d_value` and `accepted_90d_count`, `win_rate` (accepted ÷ accepted, rejected and expired, in percent, or `null`), `awaiting_approval`, `expiring_7d` and `drafts`. Values are sums of gross totals regardless of currency.',
    })
    summary(@CurrentOrg() ctx: OrgContext) {
        return this.proposals.summary(ctx);
    }

    @Get('analytics')
    @RequirePermission('proposals.analytics.read')
    @ApiOperation({
        summary: 'Get proposal analytics',
        description: [
            'Returns funnel analytics for a date range (default: the last 12 calendar months up to today) over the proposals in your scope for analytics.',
            '',
            '- Totals: `created`, `sent`, `viewed_rate` (share of sent proposals the customer opened), `accepted`, `lost` (rejected or expired in range, including proposals created or sent before the range), `win_rate`, `accepted_value`, `avg_accepted_value`, `avg_days_to_accept`.',
            '- Breakdowns: `by_status` (of proposals created in range), `lost_reasons`, `months` (created, sent, accepted and accepted value per month) and `by_owner`.',
            '- `currencies` lists the currencies involved; values are summed without conversion.',
            '',
            'Filter by `owner_membership_id`. `400` `invalid_range` when a date cannot be parsed or `from` is after `to`.',
        ].join('\n'),
    })
    analytics(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProposalAnalyticsQuerySchema)) query: ProposalAnalyticsQuery) {
        return this.flow.analytics(ctx, query);
    }

    @Get('tracking')
    @RequirePermission('proposals.proposals.read')
    @ApiOperation({
        summary: 'Get customer activity across proposals',
        description: [
            'Shows how customers engage with the proposals you can see, for a date range (default: the last 30 days).',
            '',
            '- `summary`: views today and in range, proposals viewed, `hot_proposals` (3 or more views in the last 24 hours), `not_opened` (sent more than 3 days ago and never viewed), delivery failures and average time on page.',
            '- `proposals`: the 10 most viewed proposals with views, time on page, last view and the sections read longest.',
            '- `events`: a paginated feed of customer-facing events (views, downloads, optional item changes, comments, decisions, sends, expiries), filterable by `type` and `proposal_id`. Each event includes the actor (`customer`, `staff` or `system`), time on page, IP address and user agent.',
            '',
            '`search` matches proposal title, number and company name.',
        ].join('\n'),
    })
    tracking(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProposalTrackingQuerySchema)) query: ProposalTrackingQuery) {
        return this.trackingService.tracking(ctx, query);
    }

    @Get('ai/status')
    @RequirePermission('proposals.ai.generate')
    @ApiOperation({
        summary: 'Check AI availability for proposals',
        description: 'Returns `{ configured, can_generate }`: whether the organization has an active OpenAI connection for drafting proposals, and whether you may generate drafts. When `configured` is `false`, the generate endpoint answers `available: false` with a reason. Use it to decide whether to offer AI drafting before calling generate.',
    })
    aiStatus(@CurrentOrg() ctx: OrgContext) {
        return this.ai.status(ctx);
    }

    @Get('approvals/mine')
    @RequirePermission('proposals.proposals.approve')
    @ApiOperation({
        summary: 'List proposal approvals waiting on you',
        description: 'Returns the pending approval steps assigned to you that you can decide now: the version is in review and every earlier step is approved. Oldest request first, each with the version number, gross total and proposal (number, title, currency, company).',
    })
    myApprovals(@CurrentOrg() ctx: OrgContext) {
        return this.flow.myApprovals(ctx);
    }

    @Get('lookups')
    @RequireAnyPermission('proposals.proposals.create', 'proposals.proposals.update')
    @ApiOperation({
        summary: 'Look up records for proposal forms',
        description: 'Returns picker options of one `kind`: `companies` (id, name, currency, email), `contacts`, `deals` (with value, currency and status), `projects` or `members` (active only). Archived records are excluded. `search` matches names (and emails for contacts and members); `company_id` narrows contacts, deals and projects to one company. Up to `limit` rows (default 20, max 50).',
    })
    lookups(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: LookupQuery) {
        return this.proposals.lookups(ctx, query);
    }

    @Post()
    @RequirePermission('proposals.proposals.create')
    @ApiOperation({
        summary: 'Create a proposal',
        description: [
            'Creates a `DRAFT` proposal with a number from the organization numbering sequence and a first version. You become the owner unless you pass `owner_membership_id` (assigning someone else needs `proposals.proposals.update`).',
            '',
            '**Content.** Sections, default line items, payment schedule, terms and validity come from `template_id`, otherwise starter sections in the proposal language. `content` overrides them. Totals are computed by the server.',
            '',
            "**From a deal.** With `deal_id`, the company defaults to the deal's company and the currency to the deal's currency, and the deal line items are copied unless you send `content.line_items` or `copy_deal_line_items: false`. Copying needs read access to the deal and its financials and the same currency; otherwise it is skipped, or fails when `copy_deal_line_items` is `true` (`403` `permission_denied`, `400` `deal_currency_mismatch`, `404` `deal_not_found`). The response adds `deal_line_items_copied`.",
            '',
            'Other errors: `404` `reference_not_found` or `proposal_template_not_found`; `400` `owner_assignment_denied`; `400` `payment_share_ambiguous`. Records an audit event and publishes `proposals.proposal.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProposalDto) {
        return this.proposals.create(ctx, dto);
    }

    // --- Record ----------------------------------------------------------------------------------

    @Get(':id')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Get a proposal',
        description: 'Returns the proposal with its company, contact, deal, owner, branch, template, the list of versions (without content) and `version`: the full content of the current version, or of `version_id`. The version includes sections, line items, payment schedule, approval steps, `optional_total` (value of optional items) and `editable` (`true` only for `DRAFT`). Internal sections are left out unless you hold `proposals.comments.internal.read`. `404` `proposal_not_found` or `proposal_version_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuery)) q: { version_id?: string }) {
        return this.proposals.findOne(ctx, id, q.version_id);
    }

    @Patch(':id')
    @RequirePermission('proposals.proposals.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Update a proposal',
        description: [
            'Changes header fields: number, title, customer, contact, deal, project, owner, branch, language, currency, `requires_contract`, `valid_until`, `reminder_days` and `link_access_mode`. Only the fields you send change. Content is edited per version with the version content endpoint, and the template only seeds the first version at creation, so neither is accepted here.',
            '',
            'The `number` can be corrected in any status (also after acceptance); when it fits the organization\'s numbering sequence, the sequence moves past it. Errors: `409` `proposal_number_taken` when another proposal (also one in the trash) has the number; `409` `proposal_closed` for other changes to accepted, rejected, expired or cancelled proposals; `409` `proposal_currency_locked` when changing the currency after a version was sent; `404` `reference_not_found`; `400` `owner_assignment_denied`. Returns the proposal record. Records an audit event and publishes `proposals.proposal.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProposalDto) {
        return this.proposals.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('proposals.proposals.delete')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Delete an unsent proposal',
        description: 'Moves the proposal to the Proposals trash, where it can be restored until the trash period ends; after that it is deleted for good with its versions and content. Only proposals that were never sent and have no contract can be deleted: `409` `proposal_was_sent` otherwise (cancel or archive it instead).',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.remove(ctx, id);
    }

    @Post(':id/duplicate')
    @RequirePermission('proposals.proposals.create')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Duplicate a proposal',
        description: 'Creates a new `DRAFT` proposal titled "<title> (copy)" with the same customer, deal, project and settings, and a copy of the current version content (sections, line items with their prices, payment schedule and terms). The deal line items are not copied again. You become the owner. Returns the new proposal.',
    })
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.duplicate(ctx, id);
    }

    @ApiOperation({
        summary: 'Archive a proposal',
        description: 'Sets `archived_at` so the proposal leaves the default list and the KPIs. Its status and customer link do not change. Restore it at any time. Records an audit event and publishes `proposals.proposal.archived`. Customer links keep working.',
    })
    @ApiParam(ID_PARAM)
    @Post(':id/archive')
    @RequirePermission('proposals.proposals.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.archive(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore an archived proposal',
        description: 'Clears `archived_at` so the proposal is back in the default list and the KPIs. Records an audit event and publishes `proposals.proposal.restored`. To bring back a proposal from the trash, use the trash endpoints instead. The status and versions are unchanged.',
    })
    @ApiParam(ID_PARAM)
    @Post(':id/restore')
    @RequirePermission('proposals.proposals.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.archive(ctx, id, true);
    }

    @Post(':id/cancel')
    @RequirePermission('proposals.proposals.cancel')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Cancel a proposal',
        description: 'Sets the status to `CANCELLED`: every customer link stops working and pending approval steps are closed. `409` `proposal_closed` when the proposal is already accepted, rejected, expired or cancelled. Returns the proposal record. Records an audit event and publishes `proposals.proposal.cancelled`.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.cancel(ctx, id);
    }

    @Post(':id/mark-lost')
    @RequirePermission('proposals.proposals.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Mark a proposal as lost',
        description: 'Records that the deal was lost when the customer did not decline through the link: stores `lost_reason`, sets the status to `REJECTED` (an `EXPIRED` proposal keeps its status) and revokes every customer link. The optional `note` is kept in the activity trail. `409` `proposal_closed` for accepted or cancelled proposals. Records an audit event and publishes `proposals.proposal.lost`.',
    })
    markLost(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkLostDto) {
        return this.proposals.markLost(ctx, id, dto);
    }

    @Get(':id/pdf')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Download a proposal as PDF',
        description: "Streams a version (default: the current version, or `version_id`) as a branded PDF with customer-visible content only: sections with `{{variables}}` filled, pricing table, totals and payment schedule, in the proposal's language. Sent versions are rendered once, stored in Files and streamed from there afterwards; drafts are rendered on demand.",
    })
    async downloadPdf(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuery)) q: { version_id?: string }): Promise<StreamableFile> {
        return streamable(await this.pdf.download(ctx, id, q.version_id));
    }

    @Get(':id/activity')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Get the activity of a proposal',
        description: 'Returns `{ events, deliveries }`: up to 200 proposal events, newest first (created, sent, viewed, downloaded, commented, decided, converted and so on, with the version number, IP address and user agent), and every delivery (channel, recipient, status, failure reason). `404` `proposal_not_found` when it does not exist or is outside your scope.',
    })
    activity(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.proposals.activity(ctx, id);
    }

    // --- Versions & content ---------------------------------------------------------------------------

    @Post(':id/versions')
    @RequirePermission('proposals.proposals.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Create a proposal version',
        description: [
            'Creates a new `DRAFT` version that copies the current version, or `from_version_id` to restore an older one, and makes it the current version. Other draft, in-review or approved versions become `SUPERSEDED` and their pending approval steps are closed.',
            '',
            'While a sent version is live with the customer (`SENT`, `VIEWED`, `CHANGES_REQUESTED`), the status stays and the customer keeps seeing the sent version until you send the new one; otherwise the proposal goes back to `DRAFT`.',
            '',
            'Errors: `409` `proposal_closed`; `400` `proposal_no_version`; `404` `proposal_version_not_found`. Returns the new version. Records an audit event and publishes `proposals.proposal.version_created`.',
        ].join('\n'),
    })
    createVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVersionDto) {
        return this.proposals.createVersion(ctx, id, dto);
    }

    @Put(':id/versions/:versionId/content')
    @RequirePermission('proposals.proposals.update')
    @ApiParam(ID_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Save the content of a draft version',
        description: [
            'Replaces parts of a `DRAFT` version. Each part you send (`sections`, `line_items`, `payment_schedule`) replaces the stored one completely; parts you leave out stay. Sections that carry an existing `id` keep it, so their comments stay attached. `payment_terms`, `validity_days` and `change_summary` update the version.',
            '',
            "Line amounts and version totals are computed by the server; when this version is the one shown on the proposal, the proposal totals follow.",
            '',
            'Errors: `409` `proposal_version_locked` when the version is not a draft (create a new version); `409` `proposal_closed`; `400` `payment_share_ambiguous` when a payment has both a percentage and an amount. Returns the proposal with this version. Records an audit event and publishes `proposals.proposal.content_updated`.',
        ].join('\n'),
    })
    saveContent(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string, @Body() dto: SaveProposalContentDto) {
        return this.proposals.saveContent(ctx, id, versionId, dto);
    }

    @Get(':id/compare')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Compare two proposal versions',
        description: 'Compares versions `from` and `to`. Sections are matched by type and title and line items by name; each gets a `status` (`added`, `removed`, `changed`, `same`) with the old and new values. Also returns both payment schedules, payment terms and totals side by side. Internal sections are left out unless you hold `proposals.comments.internal.read`. `404` `proposal_version_not_found`.',
    })
    compare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CompareQuery)) q: { from: string; to: string }) {
        return this.proposals.compare(ctx, id, q.from, q.to);
    }

    // --- Review & approval ------------------------------------------------------------------------------

    @Get(':id/versions/:versionId/review-preview')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Preview the approval steps of a version',
        description: 'Evaluates the enabled approval rules against this version without changing anything. Returns `metrics` (gross, net and discount totals, discount percent, recurring monthly, currency, `requires_contract`), `matched_rules` and the `steps` they would request, with approvers. No steps means submitting approves the version at once.',
    })
    reviewPreview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
        return this.flow.evaluateRules(ctx, id, versionId);
    }

    @Post(':id/versions/:versionId/submit-for-review')
    @RequirePermission('proposals.proposals.update')
    @ApiParam(ID_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Submit a proposal version for approval',
        description: [
            'Requests approval of the current draft version. The steps come from the matching approval rules, plus `approver_membership_ids` as one extra step after them. An optional `note` is added as an internal comment.',
            '',
            '- With steps: the version becomes `IN_REVIEW`, the proposal `PENDING_APPROVAL`, and `proposals.proposal.approval_requested` is published for the first step.',
            '- Without steps: the version and the proposal become `APPROVED` at once (`proposals.proposal.approved`).',
            '',
            'While a sent version is live with the customer, the proposal status does not change. Errors: `409` `proposal_closed`, `proposal_version_not_draft` or `proposal_version_not_current`; `404` `approver_not_found`. Returns the proposal with this version. Records an audit event.',
        ].join('\n'),
    })
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string, @Body() dto: SubmitForReviewDto) {
        return this.flow.submitForReview(ctx, id, versionId, dto);
    }

    @ApiOperation({
        summary: 'Get a proposal approval step',
        description: 'Returns one approval step with its approver, decision, comment and the version it belongs to (number, status and totals). `404` `proposal_approval_not_found` when the step is not part of the proposal. Use it to show an approver what they are asked to decide.',
    })
    @ApiParam(ID_PARAM) @ApiParam({ name: 'approvalId', description: 'ID of the approval step (UUID).' })
    @Get(':id/approvals/:approvalId')
    @RequirePermission('proposals.proposals.read')
    getApproval(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('approvalId', ParseUUIDPipe) approvalId: string) {
        return this.flow.getApproval(ctx, id, approvalId);
    }

    @Post(':id/approvals/:approvalId/decision')
    @RequirePermission('proposals.proposals.approve')
    @ApiParam(ID_PARAM) @ApiParam({ name: 'approvalId', description: 'ID of the approval step (UUID).' })
    @ApiOperation({
        summary: 'Decide a proposal approval step',
        description: [
            'Records your decision on a step assigned to you: `APPROVED`, `REJECTED` or `CHANGES_REQUESTED`. A comment is required unless you approve and is added as an internal comment. Steps are decided in order.',
            '',
            '- Approving the last open step approves the version and the proposal (`proposals.proposal.approved`); otherwise the next step is requested (`proposals.proposal.approval_requested`).',
            '- Rejecting or requesting changes closes the remaining steps and returns the version and proposal to `DRAFT` (`proposals.proposal.approval_rejected`).',
            '',
            'Errors: `403` `not_the_approver`; `409` `approval_already_decided`, `proposal_version_not_in_review` or `approval_step_blocked`; `400` `approval_comment_required`. Returns the proposal with this version. Records an audit event.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('approvalId', ParseUUIDPipe) approvalId: string, @Body() dto: ApprovalDecisionDto) {
        return this.flow.decide(ctx, id, approvalId, dto);
    }

    // --- Send ----------------------------------------------------------------------------------------------

    @Get(':id/send-preview')
    @RequirePermission('proposals.proposals.send')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Check whether a proposal can be sent',
        description: [
            'Runs the pre-send checklist for a version (default: the current version) without sending. `ready` is `true` when no blocking check fails. Checks: customer selected, customer-visible content, at least one line item, payment schedule adds up to 100%, approved for sending (or no rule requires approval), and the version can be sent; a contact with an email is a non-blocking check.',
            '',
            'Also returns `is_resend`, `email_enabled`, `default_valid_until` (today plus the validity days) and the default `recipients`.',
        ].join('\n'),
    })
    sendPreview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuery)) q: { version_id?: string }) {
        return this.flow.sendPreview(ctx, id, q.version_id);
    }

    @Post(':id/send')
    @RequirePermission('proposals.proposals.send')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Send a proposal to the customer',
        description: [
            "Sends a version (default: the current version) through the chosen `channels`. The version is locked (`SENT`) with its filled-in variables and a content hash, a previously sent version is superseded, and the proposal becomes `SENT` with `valid_until` (default today plus the validity days). Sending the live version again is a resend and keeps the customer's status.",
            '',
            "- A new customer link is created on every send and returned once as `public_url`; links from earlier sends keep working until you rotate the link.",
            "- `EMAIL` emails each recipient (`recipient_contact_ids` and `extra_emails`) through the organization's mail connection. `PDF` stores the PDF in Files. `LINK` and `CUSTOMER_PORTAL` record a delivery.",
            '- The response includes `deliveries` with their status (`SENT` or `FAILED` with a reason), `email_enabled` and the proposal.',
            '',
            'Errors: `409` `proposal_send_blocked` with the failing `checks`; `409` `proposal_version_not_current`; `400` `proposal_no_recipients`, `proposal_valid_until_past` or `proposal_no_version`; `404` `reference_not_found`. Records an audit event and publishes `proposals.proposal.sent`.',
        ].join('\n'),
    })
    send(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendProposalDto) {
        return this.flow.send(ctx, id, dto);
    }

    @Post(':id/share-link')
    @RequirePermission('proposals.proposals.send')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Create a new customer link',
        description: 'Revokes every existing customer link of the proposal and creates a new one, returned once as `public_url`. Use it when a link was forwarded to the wrong person. Only for sent proposals that are live or accepted: `409` `proposal_not_sent` otherwise. Records an audit event.',
    })
    rotateLink(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.flow.rotateLink(ctx, id);
    }

    // --- Comments --------------------------------------------------------------------------------------------

    @Get(':id/comments')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'List proposal comments',
        description: 'Returns the comments on the proposal, oldest first, from staff and the customer, each with its author, section and version number, plus `tasks` created from it (only tasks you can read, and only with `tasks.tasks.read`). Filter by `version_id`, `section_id` or `resolved`. Internal comments are included only when you hold `proposals.comments.internal.read`.',
    })
    comments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CommentQuery)) q: z.infer<typeof CommentQuery>) {
        return this.flow.comments(ctx, id, q);
    }

    @Post(':id/comments')
    @RequirePermission('proposals.proposals.read')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Add a proposal comment',
        description: [
            'Adds a comment to the proposal, on a version (default: the current version), optionally on a section or as a reply. Comments are internal by default.',
            '',
            '- Internal comments need `proposals.comments.internal.read`.',
            '- Customer-visible comments (`is_internal: false`) appear on the customer link and need `proposals.proposals.update`.',
            '',
            'Errors: `403` `permission_denied`; `404` `proposal_version_not_found` or `reference_not_found` for an unknown section or parent comment. Records an audit event and publishes `proposals.proposal.commented`.',
        ].join('\n'),
    })
    addComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateProposalCommentDto) {
        return this.flow.addComment(ctx, id, dto);
    }

    @Post(':id/comments/:commentId/task')
    @RequirePermission('proposals.proposals.read', 'tasks.tasks.create')
    @ApiParam(ID_PARAM) @ApiParam({ name: 'commentId', description: 'ID of the comment (UUID).' })
    @ApiOperation({
        summary: 'Create a task from a proposal comment',
        description: "Turns a review comment into a task linked to both the proposal and the comment. The title defaults to the comment's first line (up to 120 characters) and the description to the comment text with a reference to the proposal; the project defaults to the proposal's project. The task gets its number, watchers and events from the tasks module. Returns the task. `404` `proposal_comment_not_found` (also for internal comments you cannot read). Records an audit event and publishes `proposals.comment.task_created`.",
    })
    createTaskFromComment(
        @CurrentOrg() ctx: OrgContext,
        @Param('id', ParseUUIDPipe) id: string,
        @Param('commentId', ParseUUIDPipe) commentId: string,
        @Body(new ZodValidationPipe(CreateTaskFromCommentSchema)) dto: CreateTaskFromCommentDto,
    ) {
        return this.flow.createTaskFromComment(ctx, id, commentId, dto);
    }

    @ApiOperation({
        summary: 'Resolve, reopen or edit a proposal comment',
        description: [
            '`resolved: true` marks the comment resolved, `false` reopens it (needs `proposals.proposals.update`; customer comments can be resolved too).',
            '`body` changes the text of your own staff comment and sets `edited_at` (internal comments need `proposals.comments.internal.read`, customer-visible ones `proposals.proposals.update`). Comments a customer left on the proposal link, and other people\'s comments, cannot be edited: `403` `comment_not_editable`.',
            '',
            'Errors: `400` `nothing_to_update`; `403` `permission_denied` or `comment_not_editable`; `404` `proposal_comment_not_found`, also for internal comments when you lack `proposals.comments.internal.read`. Returns the comment. Records an audit event.',
        ].join('\n'),
    })
    @ApiParam(ID_PARAM) @ApiParam({ name: 'commentId', description: 'ID of the comment (UUID).' })
    @Patch(':id/comments/:commentId')
    @RequireAnyPermission('proposals.proposals.update', 'proposals.comments.internal.read')
    updateComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: UpdateProposalCommentDto) {
        return this.flow.updateComment(ctx, id, commentId, dto);
    }

    // --- AI (drafts only; humans apply) ---------------------------------------------------------------

    @Post(':id/ai/generate')
    @RequirePermission('proposals.ai.generate')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Draft proposal content with AI',
        description: [
            "Drafts sections and line items with the organization's OpenAI connection from the CRM deal (default: the proposal's deal), its non-private notes and recent activities (`include_crm_notes`), and your `notes`. Nothing is saved: review the draft and apply it.",
            '',
            "Reading the deal needs `crm.deals.read`; deal values and prices are given to the AI only with `crm.financials.read`. Default sections: executive summary, scope, deliverables, timeline, assumptions and exclusions. Pricing, payment schedule and signature sections cannot be drafted.",
            '',
            'Returns `{ available: true, run_id, model, sources, draft: { sections, line_items, assumptions }, usage }`, or `{ available: false, reason, message }` when AI is not configured, the provider fails or the spend limit is reached. Errors: `400` `ai_no_sources` without a deal or notes; `403` `permission_denied`; `404` `reference_not_found`. Records an audit event.',
        ].join('\n'),
    })
    aiGenerate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(AiGenerateProposalSchema)) dto: AiGenerateProposalDto) {
        return this.ai.generate(ctx, id, dto);
    }

    @Post(':id/ai/apply')
    @RequirePermission('proposals.ai.generate', 'proposals.proposals.update')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Apply an AI draft to a version',
        description: 'Writes a reviewed (and possibly edited) AI draft into a `DRAFT` version: `append` (default) adds the sections and line items after the existing ones, `replace` replaces the sections and/or line items you send. Applied sections are marked `is_ai_generated`, and the version records the run. Errors: `409` `proposal_closed` or `proposal_version_locked`; `400` `ai_nothing_to_apply`; `404` `proposal_version_not_found`. Returns the proposal with this version. Records an audit event and publishes `proposals.proposal.ai_draft_applied`.',
    })
    aiApply(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(AiApplyProposalSchema)) dto: AiApplyProposalDto) {
        return this.ai.apply(ctx, id, dto);
    }

    // --- Conversion --------------------------------------------------------------------------------------------

    @Post(':id/convert')
    @RequirePermission('proposals.proposals.convert')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Convert an accepted proposal to a contract',
        description: [
            'Creates a `DRAFT` contract from the exact version the customer accepted. It also needs `contracts.contracts.create`.',
            '',
            'The contract gets the proposal title (or `contract_title`), customer, owner, branch, currency, language and project; its value from the accepted totals (recurring monthly value and monthly billing when there are recurring items); the payment terms; your organization and the customer as parties, with the proposal contact as customer signatory; and its text from `contract_template_id` or the customer-visible proposal sections.',
            '',
            'Returns `{ contract_id, contract_number }`. Errors: `403` `permission_denied`; `409` `proposal_not_accepted`; `409` `proposal_already_converted` (with `contract_id`). Records an audit event and publishes `proposals.proposal.converted`.',
        ].join('\n'),
    })
    convert(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertProposalDto) {
        return this.flow.convert(ctx, id, dto);
    }

    @Post(':id/project')
    @RequirePermission('proposals.proposals.convert')
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Create a project from a proposal',
        description: [
            'Creates a delivery project from the proposal in any status (accepted or not, e.g. to start work early). It also needs `projects.projects.create`.',
            '',
            "The project gets the proposal title (or `name`), customer, owner and branch, the deal when it has no project yet (and you hold `crm.deals.read`), and, with `projects.projects.manage_budgets`, the net total of the accepted version (else the sent, else the current version) as its budget. It records that proposal version as its source, and the proposal's project is set to it. An optional `template_id` copies a project template, with dates from `planned_start`.",
            '',
            'Returns `{ project_id, project_name, linked_to_proposal }`. Errors: `403` `permission_denied`; `409` `proposal_has_project` (with `project_id`) when the proposal already has a project; project errors such as `project_template_not_found`. Records an audit event and publishes `proposals.proposal.project_created`.',
        ].join('\n'),
    })
    createProject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(CreateProjectFromProposalSchema)) dto: CreateProjectFromProposalDto) {
        return this.projects.createProject(ctx, id, dto);
    }
}
