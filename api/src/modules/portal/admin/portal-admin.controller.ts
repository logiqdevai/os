import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { PortalAdminService } from './portal-admin.service';
import {
    CreatePortalInvitationDto,
    EnableClientDto,
    PortalActivityQuery,
    PortalActivityQuerySchema,
    PortalApprovalQuery,
    PortalApprovalQuerySchema,
    PortalClientQuery,
    PortalClientQuerySchema,
    PortalInvitationQuery,
    PortalInvitationQuerySchema,
    PortalUserProjectsDto,
    PortalUserQuery,
    PortalUserQuerySchema,
    ProfileChangeQuery,
    ProfileChangeQuerySchema,
    ReviewProfileChangeDto,
    UpdateClientSettingsDto,
    UpdatePortalSettingsDto,
    UpdatePortalUserDto,
    ResendPortalInvitationDto,
} from './dto/portal-admin.dto';

const VIEW = ['portal.users.read', 'portal.users.manage', 'portal.settings.manage', 'portal.activity.read'];

@ApiTags('Client portal · Admin')
@ApiBearerAuth()
@Controller('portal/admin')
@UseGuards(JwtGuard, PermissionsGuard)
export class PortalAdminController {
    constructor(private readonly admin: PortalAdminService) { }

    @Get('overview')
    @RequireAnyPermission(...VIEW)
    @ApiOperation({
        summary: 'Get the portal overview',
        description: [
            'Returns headline numbers for the client portal: whether it is `enabled`, clients with the portal on and off, active portal users (and how many were active in the last 7 days), pending invitations and pending profile changes.',
            '',
            'Some figures depend on your other permissions: `portal_requests_open` (open tickets raised in the portal) needs `support.tickets.read`, `deliverables_awaiting_review` needs `projects.projects.read`, and `recent_activity` (the latest 8 events) needs `portal.activity.read`. Each is `null` without it.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext) {
        return this.admin.overview(ctx);
    }

    @Get('settings')
    @RequireAnyPermission(...VIEW)
    @ApiOperation({
        summary: 'Get portal settings',
        description: 'Returns the organization-wide portal settings: `enabled`, `features` (each portal area, all on unless switched off), `branding` overrides, default customer role, profile change approval, welcome message, support email, custom domain and widget settings. `organization` holds the organization values the portal falls back to (name, logo, contact email, primary color). Settings are created with defaults on first read.',
    })
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.admin.settings(ctx);
    }

    @Patch('settings')
    @RequirePermission('portal.settings.manage')
    @ApiOperation({
        summary: 'Update portal settings',
        description: [
            'Updates the organization-wide portal settings and returns them. Only the fields you send change; `features` is merged with the current toggles, while `branding` replaces the overrides (only `portal_name` and `primary_color` are kept; the logo is always the organization logo).',
            '',
            'Changing `custom_domain` also needs `organizations.domains.manage` (`403` `permission_denied`). **Errors.** `409` `portal_domain_taken` when another organization uses the domain, `404` `customer_role_not_found` for an unknown `default_role_slug`. Records `portal.settings.updated` and publishes the same event.',
        ].join('\n'),
    })
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdatePortalSettingsDto) {
        return this.admin.updateSettings(ctx, dto);
    }

    @Get('clients')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage', 'portal.settings.manage')
    @ApiOperation({
        summary: 'List portal clients',
        description: "Returns a paginated list of client companies (CRM companies of type customer, plus any company with portal settings) in name order. Each has `portal_status` (`enabled`, `disabled` or `not_set_up`), when the portal was enabled, active `users`, `pending_invitations` and the users' latest activity (`last_active_at`). Filter with `portal`; `search` matches the company name.",
    })
    clients(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortalClientQuerySchema)) q: PortalClientQuery) {
        return this.admin.clients(ctx, q);
    }

    @Get('clients/:companyId')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage', 'portal.settings.manage')
    @ApiParam({ name: 'companyId', description: 'ID of the client company, a CRM company (UUID).' })
    @ApiOperation({
        summary: 'Get a portal client',
        description: "Returns one client's portal setup: the `company`, its client-level `settings` (overrides), `portal_status`, all portal `users` with their role, the latest 50 `invitations`, the number of pending profile changes and the company's active projects with their visibility. `404` `company_not_found`.",
    })
    client(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string) {
        return this.admin.client(ctx, companyId);
    }

    @Get('clients/:companyId/contacts')
    @RequirePermission('portal.users.manage')
    @ApiParam({ name: 'companyId', description: 'ID of the client company, a CRM company (UUID).' })
    @ApiOperation({
        summary: 'List client contacts for inviting',
        description: "Returns up to 200 of the client's CRM contacts with a `portal_state` each: `user` (already has portal access), `invited` (pending invitation), `none` (can be invited) or `no_email` (cannot be invited). Use it to pick who to invite. `404` `company_not_found`.",
    })
    clientContacts(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string) {
        return this.admin.clientContacts(ctx, companyId);
    }

    @Post('clients/:companyId/enable')
    @RequirePermission('portal.settings.manage')
    @ApiParam({ name: 'companyId', description: 'ID of the client company, a CRM company (UUID).' })
    @ApiOperation({
        summary: 'Enable the portal for a client',
        description: [
            'Turns the portal on for a client company, optionally with a default customer role and a welcome message, and can invite contacts in the same call through `invitees`. Inviting needs `portal.users.manage` as well (`403` `permission_denied`).',
            '',
            'Returns the client (as in the get endpoint) plus `invitation_results`, one entry per invitee with status `invited`, `already_member` or `already_invited`. When the invitation email cannot be sent the entry carries `email_sent: false`, the `invite_url` to share another way and `email_error`. Records `portal.client.enabled` and shows in the activity feed.',
        ].join('\n'),
    })
    enable(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: EnableClientDto) {
        return this.admin.enableClient(ctx, companyId, dto);
    }

    @Post('clients/:companyId/disable')
    @RequirePermission('portal.settings.manage')
    @ApiParam({ name: 'companyId', description: 'ID of the client company, a CRM company (UUID).' })
    @ApiOperation({
        summary: 'Disable the portal for a client',
        description: 'Switches the portal off for a client company. Its users can no longer open the portal (`403` `portal_client_disabled`) but keep their accounts, so turning it back on restores access. Pending invitations are cancelled. Returns the client and records `portal.client.disabled`.',
    })
    disable(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string) {
        return this.admin.disableClient(ctx, companyId);
    }

    @Patch('clients/:companyId/settings')
    @RequirePermission('portal.settings.manage')
    @ApiParam({ name: 'companyId', description: 'ID of the client company, a CRM company (UUID).' })
    @ApiOperation({
        summary: 'Update client portal settings',
        description: 'Sets overrides for one client: `features` (on top of the organization toggles), the default customer role for new invitations and the welcome message. Creates the client settings if needed and returns the client. Records `portal.client.settings_updated`. `404` `customer_role_not_found` for an unknown role slug.',
    })
    clientSettings(@CurrentOrg() ctx: OrgContext, @Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: UpdateClientSettingsDto) {
        return this.admin.updateClientSettings(ctx, companyId, dto);
    }

    @Get('users')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage')
    @ApiOperation({
        summary: 'List portal users',
        description: 'Returns a paginated list of portal users across all clients, newest first, with their user profile, customer role, company and the number of projects they are limited to. Filter by `company_id`, `role_id` and `status`; `search` matches email and name.',
    })
    users(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortalUserQuerySchema)) q: PortalUserQuery) {
        return this.admin.users(ctx, q);
    }

    @Get('users/:id')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the portal user, i.e. their portal membership (UUID).' })
    @ApiOperation({
        summary: 'Get a portal user',
        description: 'Returns one portal user with their profile, customer role, company and `project_access` (an empty list means all customer-visible projects). `activity` holds their latest 20 audit events when you hold `portal.activity.read`, otherwise `null`. `404` `portal_user_not_found`.',
    })
    user(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.user(ctx, id);
    }

    @Patch('users/:id')
    @RequirePermission('portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the portal user, i.e. their portal membership (UUID).' })
    @ApiOperation({
        summary: 'Update a portal user',
        description: 'Changes the customer role of a portal user, or their `status`: `SUSPENDED` blocks access for now, `DEACTIVATED` ends it, `ACTIVE` reactivates. Access checks happen on every request, so changes apply at once. You cannot change your own portal access (`403` `portal_self_change`). Records `portal.user.<status>` or `portal.user.role_changed` and publishes `portal.user.updated`.',
    })
    updateUser(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePortalUserDto) {
        return this.admin.updateUser(ctx, id, dto);
    }

    @Put('users/:id/projects')
    @RequirePermission('portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the portal user, i.e. their portal membership (UUID).' })
    @ApiOperation({
        summary: 'Set project access for a portal user',
        description: "Replaces the list of projects a portal user can see. An empty list gives access to every customer-visible project of their company. Only the client's own projects are allowed (`400` `portal_project_invalid`). Returns the user and records `portal.user.project_access_changed`.",
    })
    userProjects(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalUserProjectsDto) {
        return this.admin.setUserProjects(ctx, id, dto.project_ids);
    }

    @Get('roles')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage', 'portal.settings.manage')
    @ApiOperation({
        summary: 'List customer roles',
        description: 'Returns the customer portal roles available to the organization (system templates and its own), each with the `portal.*` permission keys it grants. Use their ids as `role_id` when inviting or updating portal users.',
    })
    roles(@CurrentOrg() ctx: OrgContext) {
        return this.admin.roles(ctx);
    }

    @Get('invitations')
    @RequireAnyPermission('portal.users.read', 'portal.users.manage')
    @ApiOperation({
        summary: 'List portal invitations',
        description: 'Returns a paginated list of portal invitations, newest first, with the invited email, status, customer role, company, inviter, expiry and how often it was sent. Pending invitations past their expiry are reported as `EXPIRED`. Filter by `company_id` and `status`; `search` matches the email.',
    })
    invitations(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortalInvitationQuerySchema)) q: PortalInvitationQuery) {
        return this.admin.invitationsList(ctx, q);
    }

    @Post('invitations')
    @RequirePermission('portal.users.manage')
    @ApiOperation({
        summary: 'Invite people to the portal',
        description: [
            "Invites CRM contacts of a client company to the portal; the email address comes from each contact. Each invitee can get a customer role, otherwise the client's or the portal's default role applies. Invitation links are valid for `expires_in_days` (default 14). If the client has no portal settings yet, the portal is enabled for it.",
            '',
            "Emails go out through the organization's own email connection. The response lists one result per address (`invited`, `already_member` or `already_invited`); when an email cannot be sent the result has `email_sent: false`, the `invite_url` and `email_error`. Records `portal.invitation.sent` per invitation.",
            '',
            '**Errors.** `404` `contact_not_found` for contacts outside the client, `400` `contact_email_missing`, `409` `portal_client_disabled` when the portal is off for the client.',
        ].join('\n'),
    })
    invite(@CurrentOrg() ctx: OrgContext, @Body() dto: CreatePortalInvitationDto) {
        return this.admin.invite(ctx, dto);
    }

    @Post('invitations/:id/resend')
    @RequirePermission('portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the portal invitation (UUID).' })
    @ApiOperation({
        summary: 'Resend a portal invitation',
        description: 'Sends a pending or expired invitation again with a new link; earlier links stop working. Resending keeps the current expiry; to extend it, send `expires_in_days` (1–60, counted from now). An invitation that has already expired needs `expires_in_days` (`409` `invitation_expired` without it). The email states the real expiry date. Returns the send result, including `invite_url` when the email could not be sent. `409` `invitation_not_pending` for accepted or cancelled invitations.',
    })
    resend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResendPortalInvitationDto) {
        return this.admin.resend(ctx, id, dto.expires_in_days);
    }

    @Post('invitations/:id/cancel')
    @RequirePermission('portal.users.manage')
    @ApiParam({ name: 'id', description: 'ID of the portal invitation (UUID).' })
    @ApiOperation({
        summary: 'Cancel a portal invitation',
        description: 'Cancels a pending or expired invitation so its link no longer works, and returns it. Records `portal.invitation.cancelled`. `409` `invitation_not_pending` for accepted or already cancelled invitations.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.cancel(ctx, id);
    }

    @Get('profile-changes')
    @RequirePermission('portal.profile_changes.review')
    @ApiOperation({
        summary: 'List profile change requests',
        description: 'Returns a paginated list, newest first, of changes customers proposed to their company, contact or billing details, with the company, contact and requesting user. Filter by `status` and `company_id`.',
    })
    profileChanges(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProfileChangeQuerySchema)) q: ProfileChangeQuery) {
        return this.admin.profileChanges(ctx, q);
    }

    @Post('profile-changes/:id/approve')
    @RequirePermission('portal.profile_changes.review')
    @ApiParam({ name: 'id', description: 'ID of the profile change request (UUID).' })
    @ApiOperation({
        summary: 'Approve a profile change',
        description: 'Approves a pending change request and applies the proposed values to the company, contact or billing profile in one step. Applying writes that record, so you also need `crm.companies.update`, `crm.contacts.update` or `finance.billing_profiles.manage` for the target (`403` `permission_denied`). A changed VAT number must be validated again. Returns the request; records and publishes `portal.profile_change.approved`. `409` `profile_change_decided` when it was already decided.',
    })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewProfileChangeDto) {
        return this.admin.reviewProfileChange(ctx, id, true, dto.review_note);
    }

    @Post('profile-changes/:id/reject')
    @RequirePermission('portal.profile_changes.review')
    @ApiParam({ name: 'id', description: 'ID of the profile change request (UUID).' })
    @ApiOperation({
        summary: 'Reject a profile change',
        description: 'Rejects a pending change request without changing any record, with an optional `review_note` for the customer. Returns the request; records and publishes `portal.profile_change.rejected`. `409` `profile_change_decided` when it was already decided.',
    })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewProfileChangeDto) {
        return this.admin.reviewProfileChange(ctx, id, false, dto.review_note);
    }

    @Get('activity')
    @RequirePermission('portal.activity.read')
    @ApiOperation({
        summary: 'List portal activity',
        description: 'Returns a paginated feed of audit events by portal users, plus all `portal.*` events (such as invitations and settings changes) when no `company_id` is given, newest first. Each row has the actor, `is_portal_user`, the company, and a `link` to the related page when you can open it.',
    })
    activity(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortalActivityQuerySchema)) q: PortalActivityQuery) {
        return this.admin.activity(ctx, q);
    }

    @Get('approvals')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List deliverable approvals',
        description: 'Returns a paginated list of customer-visible deliverables on customer-visible projects, by due date, with the project and company, approvers and the latest review. `state` selects `awaiting` (ready for review or submitted; default), `changes_requested`, `decided` (accepted or rejected) or `all`. Filter by `company_id`; `search` matches the deliverable name.',
    })
    approvals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PortalApprovalQuerySchema)) q: PortalApprovalQuery) {
        return this.admin.approvals(ctx, q);
    }
}
