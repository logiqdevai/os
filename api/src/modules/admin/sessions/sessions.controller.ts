import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SessionsService } from './sessions.service';
import { RevokeAllSessionsDto, RevokeSessionDto, SessionQuery, SessionQuerySchema } from './dto/session.dto';

/** Members' active sessions. Own sessions are under /auth/sessions. */
@ApiTags('Admin · Sessions')
@ApiBearerAuth()
@Controller('sessions')
@UseGuards(JwtGuard, PermissionsGuard)
export class SessionsController {
    constructor(private readonly sessions: SessionsService) { }

    @Get()
    @RequirePermission('users.sessions.read')
    @ApiOperation({
        summary: 'List active sessions',
        description: [
            'Lists sessions that are not revoked or expired, and not already signed out of your organization, for people who are members of your organization, most recently active first by default (`order_by` accepts `last_activity_at`, `created_at` or `expires_at`).',
            '',
            '`search` matches IP address, browser, device and the person\'s email or display name; `member_id` limits the list to one member. Each session shows device, browser, IP, approximate location, timestamps, the member (with their account), `current` (the session making this request) and `in_this_organization` (the session is currently working in this organization; only then are its `active_branch_ids` shown).',
            '',
            'With `users.sessions.read` scoped to branches or teams you only see members of those branches or teams.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SessionQuerySchema)) query: SessionQuery, @CurrentUser('session_id') sessionId: string | null) {
        return this.sessions.findAll(ctx, query, sessionId ?? null);
    }

    @Post('revoke-all')
    @HttpCode(200)
    @RequirePermission('users.sessions.revoke')
    @ApiOperation({
        summary: 'Revoke all sessions',
        description: [
            'Signs every active session of the members in your scope out of your organization at once, or only one member\'s when `member_id` is set. Your own current session is always kept. Returns `revoked`, the number of sessions signed out.',
            '',
            'Sessions belong to the person\'s account: they are refused in your organization only (`401` `session_revoked`) and keep working in the person\'s other organizations. With `users.sessions.revoke` scoped to branches or teams only members of those branches or teams are affected. The optional `reason` is recorded in the audit event. Records one `session.revoked` audit event (with the count) and publishes `users.session.revoked`.',
        ].join('\n'),
    })
    revokeAll(@CurrentOrg() ctx: OrgContext, @Body() dto: RevokeAllSessionsDto, @CurrentUser('session_id') sessionId: string | null) {
        return this.sessions.revokeAll(ctx, dto, sessionId ?? null);
    }

    @Post(':id/revoke')
    @HttpCode(200)
    @RequirePermission('users.sessions.revoke')
    @ApiOperation({
        summary: 'Revoke a session',
        description: [
            'Signs one session out of your organization: its next request to this organization answers `401` `session_revoked`. The session keeps working in the person\'s other organizations. The optional `reason` is recorded in the audit event. Records a `session.revoked` audit event and publishes `users.session.revoked`.',
            '',
            'Errors: `404` `session_not_found` when the session has ended or belongs to someone outside your scope; `400` `cannot_revoke_current_session` for the session making the request (sign out instead).',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the session (UUID), as returned by the session list.' })
    revoke(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeSessionDto, @CurrentUser('session_id') sessionId: string | null) {
        return this.sessions.revoke(ctx, id, dto.reason, sessionId ?? null);
    }
}
