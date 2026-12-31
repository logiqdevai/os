import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto, InvitationQuery, InvitationQuerySchema, ResendInvitationDto } from './dto/invitation.dto';

@ApiTags('Admin · Invitations')
@ApiBearerAuth()
@Controller('invitations')
@UseGuards(JwtGuard, PermissionsGuard)
export class InvitationsController {
    constructor(private readonly invitations: InvitationsService) { }

    @Get()
    @RequireAnyPermission('users.members.read', 'users.members.invite')
    @ApiOperation({
        summary: 'List member invitations',
        description: [
            'Lists invitations to join the organization as a member, newest first by default (`order_by`: `created_at`, `expires_at`, `email`). `search` matches the invited email address.',
            '',
            'A `PENDING` invitation whose expiry date has passed is returned, and filtered, as `EXPIRED`: `status=PENDING` returns only invitations that can still be accepted. Each item includes the role, scope, branch, team, modules, the inviter, `send_count`, `last_sent_at` and, once accepted, the resulting `membership_id`. Invitation links are never returned here.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InvitationQuerySchema)) query: InvitationQuery) {
        return this.invitations.findAll(ctx, query);
    }

    @Post()
    @RequirePermission('users.members.invite')
    @ApiOperation({
        summary: 'Invite people',
        description: [
            "Invites up to 50 email addresses in one call. Each new invitation gets a one-time link, valid for `expires_in_days` (default 7), and is emailed through the organization's own email connection. Acceptance assigns the optional role at the given scope, branch, team and modules.",
            '',
            'The response has one entry per unique address in `results`, with `status`:',
            '',
            '- `invited`: a new invitation was created. When the email could not be sent, `email_sent` is `false` and the entry carries `invite_url` (shown only this once) and `email_error`, so you can share the link yourself.',
            '- `already_member`: the person is already an active or suspended member; nothing is sent.',
            '- `already_invited`: a pending invitation exists; its `invitation_id` is returned and nothing is sent.',
            '',
            'Inviting `EXTERNAL_COLLABORATOR` or `GUEST` types also requires `users.external_collaborators.manage`. The role must be published, not a portal role, and grant nothing you do not hold yourself. Each invitation records an `invitation.sent` audit event and emits `users.invitation.sent`.',
            '',
            '**Errors.** `403` `invitation_policy_admins_only` when the security policy limits invitations to holders of `users.members.manage`; `400` `invitation_domain_not_allowed` (with `emails`) for internal members outside the allowed domains; `403` `privilege_escalation`; `400` `role_not_published`, `role_not_assignable`, `scope_required`, `invalid_valid_until`; `404` `role_not_found`, `scope_not_found`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateInvitationDto) {
        return this.invitations.create(ctx, dto);
    }

    @Post(':id/resend')
    @HttpCode(200)
    @RequirePermission('users.members.invite')
    @ApiOperation({
        summary: 'Resend an invitation',
        description: [
            'Sends a pending or expired invitation again with a new link. The previous link stops working, the invitation is `PENDING` and `send_count` increases.',
            '',
            '**Expiry.** Resending keeps the current expiry. To extend it, send `expires_in_days` (1 to 30): the new link then expires that many days from now. An invitation that has already expired needs `expires_in_days` (`409` `invitation_expired` without it). The email states the real expiry date.',
            '',
            'Returns a single result like the invite endpoint: when the email could not be sent, `email_sent` is `false` and the response includes `invite_url` (shown only this once) and `email_error`. Records an `invitation.sent` audit event and emits `users.invitation.sent`.',
            '',
            '`409` `invitation_not_pending` for accepted, cancelled or rejected invitations; `409` `invitation_expired` (see above); `404` `invitation_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invitation (UUID).' })
    resend(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResendInvitationDto) {
        return this.invitations.resend(ctx, id, dto.expires_in_days);
    }

    @Post(':id/cancel')
    @HttpCode(200)
    @RequirePermission('users.members.invite')
    @ApiOperation({
        summary: 'Cancel an invitation',
        description: [
            'Cancels a pending or expired invitation so its link can no longer be used, and returns the updated invitation with status `CANCELLED`.',
            '',
            'Records an `invitation.cancelled` audit event and emits `users.invitation.cancelled`. `409` `invitation_not_pending` for accepted, cancelled or rejected invitations; `404` `invitation_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invitation (UUID).' })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.invitations.cancel(ctx, id);
    }
}
