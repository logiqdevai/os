import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiParam, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { PortalGuard } from '../common/portal.guard';
import { CurrentPortal, PortalContext, PortalMember, RequirePortalPermission } from '../common/portal-context';
import { PortalCustomerService } from './portal-customer.service';
import {
    CreatePortalRequestDto,
    DeliverableReviewDto,
    PortalListQuery,
    PortalListQuerySchema,
    PortalMessageDto,
    PortalRatingDto,
    PortalTeamInviteDto,
    PortalTeamUpdateDto,
    ProfileChangeRequestDto,
    StartPortalConversationDto,
    UpdatePortalRequestDto,
} from './dto/portal-customer.dto';

class KnowledgeFeedbackDto {
    @ApiProperty({ description: '`true` when the article helped, `false` when it did not.' })
    @IsBoolean()
    is_helpful: boolean;

    @ApiProperty({ required: false, description: 'Optional feedback for the agency (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;
}

/** Session bootstrap that needs only a signed-in user (before a company is chosen). */
@ApiTags('Client portal · Customer')
@ApiBearerAuth()
@Controller('portal/me')
@UseGuards(JwtGuard)
export class PortalSessionController {
    constructor(private readonly portal: PortalCustomerService) { }

    @Get('memberships')
    @ApiOperation({
        summary: 'List your portal memberships',
        description: 'Lists every company the signed-in user can open in the client portal: the membership `id`, the agency `organization` (name, logo, slug), the customer `company`, your role name and when you were last active, most recently used first. Send the chosen `id` as the `X-Portal-Membership-Id` header on the other portal endpoints when there is more than one.',
    })
    memberships(@CurrentUser('id') userId: string) {
        return this.portal.memberships(userId);
    }
}

/**
 * Customer portal API. Guards: JwtGuard → PortalGuard (portal.* keys of the caller's customer role only).
 * Send `X-Portal-Membership-Id` (from GET /portal/me/memberships) when the user belongs to several companies.
 */
@ApiTags('Client portal · Customer')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Portal-Membership-Id', required: false, description: 'Portal membership to act as, from the portal memberships endpoint. Required when your account can open more than one company; otherwise the only active membership is used.' })
@Controller('portal')
@UseGuards(JwtGuard, PortalGuard)
export class PortalCustomerController {
    constructor(private readonly portal: PortalCustomerService) { }

    @Get('me')
    @PortalMember()
    @ApiOperation({
        summary: 'Get the portal session',
        description: [
            'Returns what a portal client needs to start: your user profile, `membership_id`, the agency `organization` with its public contact details, the `branding` to apply (portal name, logos, colors, footer text), your `company`, your customer `role` and its `portal.*` `permissions`, the `features` switched on for your company, the welcome message, the support email and whether profile changes need approval.',
            '',
            '**Errors.** `404` `portal_membership_not_found` without an active portal membership, `403` `portal_membership_required` when you belong to several companies and sent no `X-Portal-Membership-Id`, `403` `portal_disabled` or `portal_client_disabled` when the portal is switched off, `403` `mfa_enrollment_required` when the agency requires two-step verification and you have not set it up.',
        ].join('\n'),
    })
    me(@CurrentPortal() p: PortalContext) {
        return this.portal.me(p);
    }

    @Get('dashboard')
    @PortalMember()
    @ApiOperation({
        summary: 'Get the portal dashboard',
        description: 'Returns the dashboard in one call: up to five recent items each of `projects`, `approvals` waiting for you, open `requests`, outstanding `invoices` (with totals per currency), `documents` and `conversations` (with the unread count), plus customer-visible incident `announcements` from the last 14 days. A widget is `null` when its portal area is off or your role lacks the matching permission.',
    })
    dashboard(@CurrentPortal() p: PortalContext) {
        return this.portal.dashboard(p);
    }

    // --- Projects & approvals ------------------------------------------------------------------

    @Get('projects')
    @RequirePortalPermission('portal.projects.read')
    @ApiOperation({
        summary: 'List your projects',
        description: "Returns a paginated list of your company's customer-visible, active projects, limited to the projects you were given access to when the agency set a list. Each has its status, health, progress, key dates and `approvals_waiting` (deliverables waiting for review). Ongoing projects come first; `search` matches the name. Requires `portal.projects.read` in your portal role. Returns `403` `portal_feature_disabled` when the projects area is switched off for your company.",
    })
    projects(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.projects(p, q);
    }

    @Get('projects/:id')
    @RequirePortalPermission('portal.projects.read')
    @ApiParam({ name: 'id', description: 'ID of the project (UUID).' })
    @ApiOperation({
        summary: 'Get a project',
        description: 'Returns one of your projects with its customer-visible milestones and deliverables (with their latest reviews), the last 20 published status updates, up to 100 customer-visible tasks, and the agency team (names, photos and project roles). `can_approve` tells whether your role may review deliverables. Requires `portal.projects.read`. `404` `project_not_found`.',
    })
    project(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.portal.project(p, id);
    }

    @Get('approvals')
    @RequirePortalPermission('portal.deliverables.approve', 'portal.projects.read')
    @ApiOperation({
        summary: 'List deliverable approvals',
        description: 'Returns a paginated list of customer-visible deliverables of your projects that wait for review, by due date. Send `status=decided` for the history (accepted, rejected or with changes requested). Each row has the project, the latest reviews, `approver_count` and `you_can_decide`, which is true when your role can approve and you are one of the named approvers (or none are named). Requires `portal.deliverables.approve` or `portal.projects.read`.',
    })
    approvals(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.approvals(p, q);
    }

    @Post('deliverables/:id/review')
    @RequirePortalPermission('portal.deliverables.approve')
    @ApiParam({ name: 'id', description: 'ID of the deliverable (UUID).' })
    @ApiOperation({
        summary: 'Review a deliverable',
        description: [
            'Records your decision on a deliverable waiting for review: `ACCEPTED`, `CHANGES_REQUESTED` or `REJECTED`. A comment is required unless you accept (`400` `deliverable_comment_required`). When the deliverable needs every required approver, it is only accepted once all of them have accepted since it was last submitted; until then your approval is recorded and the status stays.',
            '',
            'Returns the deliverable `id` and resulting `status`. The agency team is notified and the decision shows in the project activity. Requires `portal.deliverables.approve`. **Errors.** `404` `deliverable_not_found`, `409` `deliverable_not_awaiting`, `403` `deliverable_not_approver`.',
        ].join('\n'),
    })
    review(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeliverableReviewDto) {
        return this.portal.reviewDeliverable(p, id, dto);
    }

    // --- Requests --------------------------------------------------------------------------------

    @Get('requests')
    @RequirePortalPermission('portal.requests.read')
    @ApiOperation({
        summary: 'List your requests',
        description: "Returns a paginated list of your company's support requests, most recently updated first, with their reference, subject, type, priority, a customer-facing status label and whether someone is assigned. Filter with `status=open` or `status=closed` and `project_id`; `search` matches the subject and reference. Requires `portal.requests.read`. Returns `403` `portal_feature_disabled` when the requests area is switched off for your company.",
    })
    requests(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.requests(p, q);
    }

    @Get('requests/:idOrReference')
    @RequirePortalPermission('portal.requests.read')
    @ApiParam({ name: 'idOrReference', description: 'ID of the request (UUID) or its reference, case-insensitive.' })
    @ApiOperation({
        summary: 'Get a request',
        description: "Returns one of your company's requests with its description, the public message thread (internal notes are never included; `mine` marks your messages), linked customer-visible work items, your satisfaction `rating` if one was asked for, and `can_edit` / `can_reply` flags. Requires `portal.requests.read`. `404` `request_not_found`.",
    })
    request(@CurrentPortal() p: PortalContext, @Param('idOrReference') idOrReference: string) {
        return this.portal.request(p, idOrReference);
    }

    @Post('requests')
    @RequirePortalPermission('portal.requests.create')
    @ApiOperation({
        summary: 'Open a request',
        description: "Opens a support request for your company. It becomes a ticket in the agency's support desk, visible to you, with you as the requester; priority defaults to `NORMAL`. Optionally link one of your projects (`404` `project_not_found` otherwise). Returns the request as in the get endpoint and records `portal.request.created`. Requires `portal.requests.create`. Returns `403` `portal_feature_disabled` when the requests area is switched off for your company.",
    })
    createRequest(@CurrentPortal() p: PortalContext, @Body() dto: CreatePortalRequestDto) {
        return this.portal.createRequest(p, dto);
    }

    @Patch('requests/:id')
    @RequirePortalPermission('portal.requests.create')
    @ApiParam({ name: 'id', description: 'ID of the request (UUID).' })
    @ApiOperation({
        summary: 'Edit a request',
        description: 'Changes the subject, description or priority of a request while it is still new and unassigned. Once the team picks it up the answer is `409` `request_locked`; add a reply instead. Returns the updated request. Requires `portal.requests.create`.',
    })
    updateRequest(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePortalRequestDto) {
        return this.portal.updateRequest(p, id, dto);
    }

    @Post('requests/:id/replies')
    @RequirePortalPermission('portal.requests.create')
    @ApiParam({ name: 'id', description: 'ID of the request (UUID).' })
    @ApiOperation({
        summary: 'Reply to a request',
        description: "Adds your message to the request's public thread and notifies the support team. Replies are possible until the request is closed (`409` `request_closed`; open a new request instead). Returns the updated request. Requires `portal.requests.create`.",
    })
    reply(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalMessageDto) {
        return this.portal.replyToRequest(p, id, dto.body);
    }

    @Post('requests/:id/rating')
    @RequirePortalPermission('portal.requests.create')
    @ApiParam({ name: 'id', description: 'ID of the request (UUID).' })
    @ApiOperation({
        summary: 'Rate a request',
        description: 'Submits a satisfaction rating from 1 to 5, with an optional comment, for a request the team asked you to rate (usually after it was resolved). `409` `csat_not_requested` when there is no open rating request. Requires `portal.requests.create`.',
    })
    rate(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalRatingDto) {
        return this.portal.rateRequest(p, id, dto.rating, dto.comment);
    }

    // --- Messages (support conversations) ------------------------------------------------------

    @Get('conversations')
    @RequirePortalPermission('portal.conversations.participate')
    @ApiOperation({
        summary: 'List your conversations',
        description: 'Returns a paginated list of your support conversations: the ones you started and every portal conversation of your company, latest activity first. Each has its subject, a simplified `status` (`OPEN` or `RESOLVED`), the linked request, a preview of the last public message and `unread` when the team replied since you last read it. Requires `portal.conversations.participate`. Returns `403` `portal_feature_disabled` when the conversations area is switched off for your company.',
    })
    conversations(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.conversationsList(p, q);
    }

    @Get('conversations/:id')
    @RequirePortalPermission('portal.conversations.participate')
    @ApiParam({ name: 'id', description: 'ID of the conversation (UUID).' })
    @ApiOperation({
        summary: 'Get a conversation',
        description: 'Returns one conversation with its public messages, oldest first (internal notes are never included; `mine` marks your messages), and marks it as read for you. Requires `portal.conversations.participate`. `404` `conversation_not_found`.',
    })
    conversation(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.portal.conversation(p, id);
    }

    @Post('conversations')
    @RequirePortalPermission('portal.conversations.participate')
    @ApiOperation({
        summary: 'Start a conversation',
        description: "Starts a new conversation with the agency's support team in its default inbox, with a subject and your first message. The team is notified and it shows in the agency's activity feed. Returns the conversation. Requires `portal.conversations.participate`.",
    })
    start(@CurrentPortal() p: PortalContext, @Body() dto: StartPortalConversationDto) {
        return this.portal.startConversation(p, dto);
    }

    @Post('conversations/:id/messages')
    @RequirePortalPermission('portal.conversations.participate')
    @ApiParam({ name: 'id', description: 'ID of the conversation (UUID).' })
    @ApiOperation({
        summary: 'Reply in a conversation',
        description: 'Adds your message to a conversation and notifies the support team. Returns the updated conversation. Requires `portal.conversations.participate`. `404` `conversation_not_found`.',
    })
    message(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalMessageDto) {
        return this.portal.postConversationMessage(p, id, dto.body);
    }

    // --- Documents, agreements, billing --------------------------------------------------------

    @Get('documents')
    @RequirePortalPermission('portal.documents.read')
    @ApiOperation({
        summary: 'List shared documents',
        description: 'Returns a paginated list, newest first, of documents the agency shared with your company or on your visible projects, including the files your team uploaded (`uploaded_via_portal`). Filter by `project_id`; `search` matches the title and file name. Download a file with the document download endpoint. Requires `portal.documents.read`. Returns `403` `portal_feature_disabled` when the documents area is switched off for your company.',
    })
    documents(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.documents(p, q);
    }

    @Get('proposals')
    @RequirePortalPermission('portal.proposals.read')
    @ApiOperation({
        summary: 'List your proposals',
        description: 'Returns a paginated list of proposals sent to your company (sent, viewed, changes requested, accepted, rejected or expired), newest first, with number, title, status, totals and dates. `can_accept` is true for open proposals when your role holds `portal.proposals.accept`. Requires `portal.proposals.read`. Returns `403` `portal_feature_disabled` when the proposals area is switched off for your company.',
    })
    proposals(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.proposals(p, q);
    }

    @Get('contracts')
    @RequirePortalPermission('portal.contracts.read')
    @ApiOperation({
        summary: 'List your contracts',
        description: "Returns a paginated list of your company's customer-visible contracts (drafts and internal stages are never shown), most recently updated first, with number, title, status, value and dates. `awaiting_signature` marks contracts out for signature. Requires `portal.contracts.read`. Returns `403` `portal_feature_disabled` when the contracts area is switched off for your company.",
    })
    contracts(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.contracts(p, q);
    }

    @Get('contracts/:id')
    @RequirePortalPermission('portal.contracts.read')
    @ApiParam({ name: 'id', description: 'ID of the contract (UUID).' })
    @ApiOperation({
        summary: 'Get a contract',
        description: 'Returns a contract with its parties and the sections of the version shared with you: the newest one sent for signature, signed or marked visible; drafts are never returned. Includes `can_sign` (out for signature and your role holds `portal.contracts.sign`) and `can_download`. Viewing is recorded as `portal.contract.viewed`. Requires `portal.contracts.read`. `404` `contract_not_found`.',
    })
    contract(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.portal.contract(p, id);
    }

    @Get('invoices')
    @RequirePortalPermission('portal.invoices.read')
    @ApiOperation({
        summary: 'List your invoices',
        description: "Returns a paginated list of your company's issued invoices, newest first, with totals, amount paid and due, and dates, plus `outstanding` amounts per currency. Filter with `status=outstanding` or `status=paid`. Unpaid invoices carry a `pay_url` for online payment when your role holds `portal.invoices.pay`. Requires `portal.invoices.read`. Returns `403` `portal_feature_disabled` when the billing area is switched off for your company.",
    })
    invoices(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery) {
        return this.portal.invoices(p, q);
    }

    // --- Help center ---------------------------------------------------------------------------

    @Get('knowledge')
    @PortalMember()
    @ApiOperation({
        summary: 'Get the help center',
        description: "Returns the agency's help center home for customers: categories and featured articles, including articles published only for customers as well as public ones. Returns `403` `portal_feature_disabled` when the knowledge area is switched off for your company.",
    })
    knowledge(@CurrentPortal() p: PortalContext) {
        return this.portal.knowledgeHome(p);
    }

    @Get('knowledge/articles')
    @PortalMember()
    @ApiQuery({ name: 'category', required: false, description: 'Slug of a help center category.', schema: { type: 'string' } })
    @ApiOperation({
        summary: 'Search help articles',
        description: 'Returns a paginated list of published help articles visible to customers. `search` matches the article text and `category` limits results to one category (by slug). Returns `403` `portal_feature_disabled` when the knowledge area is switched off for your company.',
    })
    knowledgeArticles(@CurrentPortal() p: PortalContext, @Query(new ZodValidationPipe(PortalListQuerySchema)) q: PortalListQuery, @Query('category') category?: string) {
        return this.portal.knowledgeArticles(p, { ...q, category });
    }

    @Get('knowledge/articles/:slug')
    @PortalMember()
    @ApiParam({ name: 'slug', description: 'URL slug of the article.' })
    @ApiOperation({
        summary: 'Get a help article',
        description: 'Returns one published help article visible to customers, by its slug, with its content. Returns `403` `portal_feature_disabled` when the knowledge area is switched off for your company.',
    })
    knowledgeArticle(@CurrentPortal() p: PortalContext, @Param('slug') slug: string) {
        return this.portal.knowledgeArticle(p, slug);
    }

    @Post('knowledge/articles/:slug/feedback')
    @PortalMember()
    @ApiParam({ name: 'slug', description: 'URL slug of the article.' })
    @ApiOperation({
        summary: 'Rate a help article',
        description: 'Records whether an article was helpful, with an optional comment, so the agency can improve its help center. Returns `403` `portal_feature_disabled` when the knowledge area is switched off for your company.',
    })
    knowledgeFeedback(@CurrentPortal() p: PortalContext, @Param('slug') slug: string, @Body() dto: KnowledgeFeedbackDto) {
        return this.portal.knowledgeFeedback(p, slug, dto.is_helpful, dto.comment);
    }

    // --- Company & team ------------------------------------------------------------------------

    @Get('company')
    @PortalMember()
    @ApiOperation({
        summary: 'Get your company profile',
        description: "Returns your company's details as the agency holds them, its billing details, up to 100 contacts and pending profile change requests. `can_edit` tells whether you may propose changes, and `editable_company_fields`, `editable_contact_fields` and `editable_billing_fields` list the fields you can change.",
    })
    company(@CurrentPortal() p: PortalContext) {
        return this.portal.company(p);
    }

    @Post('company/profile-changes')
    @RequirePortalPermission('portal.users.manage', 'portal.settings.manage')
    @ApiOperation({
        summary: 'Propose profile changes',
        description: [
            'Proposes new values for your company details (`target` `COMPANY`, default), one contact (send `contact_id`) or the billing details (`BILLING_PROFILE`). Only the editable fields count, and only values that differ from the current ones are kept.',
            '',
            'When the agency requires approval the request stays `PENDING` until someone reviews it; otherwise it is applied at once with status `AUTO_APPLIED`. Either way the agency sees it in its activity feed. Returns the change request. Requires `portal.users.manage` or `portal.settings.manage`. `404` `contact_not_found`, `400` `profile_field_invalid` for an empty billing legal name.',
        ].join('\n'),
    })
    profileChange(@CurrentPortal() p: PortalContext, @Body() dto: ProfileChangeRequestDto) {
        return this.portal.requestProfileChange(p, dto);
    }

    @Get('team')
    @PortalMember()
    @ApiOperation({
        summary: 'List your team',
        description: "Returns your company's portal users with their role, status and last activity (`is_me` marks you). With `portal.users.manage` it also returns the pending `invitations` and the customer `roles` you can assign, and `can_manage` is true.",
    })
    team(@CurrentPortal() p: PortalContext) {
        return this.portal.team(p);
    }

    @Post('team/invitations')
    @RequirePortalPermission('portal.users.manage')
    @ApiOperation({
        summary: 'Invite colleagues',
        description: "Invites up to 20 email addresses to your company's portal, with an optional role and message; without a role the default customer role applies. You cannot give a role with permissions you do not have yourself (`403` `portal_role_escalation`). Returns one result per address (`invited`, `already_member` or `already_invited`, and whether the email was sent). Requires `portal.users.manage`.",
    })
    invite(@CurrentPortal() p: PortalContext, @Body() dto: PortalTeamInviteDto) {
        return this.portal.inviteColleagues(p, dto);
    }

    @Post('team/invitations/:id/cancel')
    @RequirePortalPermission('portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the invitation (UUID).' })
    @ApiOperation({
        summary: 'Cancel an invitation',
        description: "Cancels a pending or expired invitation to your company's portal so its link stops working, and returns it. Requires `portal.users.manage`. `404` `invitation_not_found`, `409` `invitation_not_pending`.",
    })
    cancelInvite(@CurrentPortal() p: PortalContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.portal.cancelInvitation(p, id);
    }

    @Patch('team/:membershipId')
    @RequirePortalPermission('portal.users.manage')
    @ApiParam({ name: 'membershipId', description: 'Portal membership ID of the colleague (UUID).' })
    @ApiOperation({
        summary: 'Update a colleague',
        description: "Changes a colleague's customer role, or deactivates (`DEACTIVATED`) or reactivates (`ACTIVE`) their portal access. You cannot change your own access (`403` `portal_self_change`) or give more permissions than you have (`403` `portal_role_escalation`). Returns the membership's `id`, `status` and `role`. Requires `portal.users.manage`. `404` `portal_user_not_found`.",
    })
    updateMember(@CurrentPortal() p: PortalContext, @Param('membershipId', ParseUUIDPipe) id: string, @Body() dto: PortalTeamUpdateDto) {
        return this.portal.updateTeamMember(p, id, dto);
    }
}
