import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { COPY_CATEGORY_KEYS, type CopyCategoryKey } from '../../admin/organizations/copy/organization-copy.categories';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { EmailAuthService } from '../services/email.service';
import { RegisterEmailDto } from '../dto/register-email.dto';
import { LoginEmailDto } from '../dto/login-email.dto';
import { AuthResponse } from '../entities/auth-response.entity';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';

class TokenDto {
    @ApiProperty({ description: 'Invitation token from the invitation link.' }) @IsString() token: string;
}

class CopyFromOrganizationDto {
    @ApiProperty({ description: 'ID of the existing organization to copy from (UUID). You must be an active member holding `organizations.organization.copy` there.' }) @IsUUID() organization_id: string;
    @ApiProperty({ enum: COPY_CATEGORY_KEYS, isArray: true, example: ['settings', 'structure', 'roles'], description: 'What to copy. Each category also needs its read access in the source organization; `GET /organizations` lists the categories you may copy (`copy_categories`).' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(COPY_CATEGORY_KEYS.length) @IsIn(COPY_CATEGORY_KEYS, { each: true }) categories: CopyCategoryKey[];
}

class CreateOrganizationDto {
    @ApiProperty({ example: 'Logiqdev', description: 'Display name of the new organization (2–120 characters).' }) @IsString() @MinLength(2) @MaxLength(120) name: string;
    /** Browser IANA timezone; becomes the organization's default timezone. */
    @ApiProperty({ required: false, example: 'Europe/Athens', description: "IANA timezone; becomes the organization's default timezone." }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
    /** ISO 3166-1 alpha-2; seeds the organization's tax rates. */
    @ApiProperty({ required: false, example: 'GR', description: "Country as an ISO 3166-1 alpha-2 code; seeds the organization's tax rates." }) @IsOptional() @Matches(/^[A-Za-z]{2}$/, { message: 'Use a two-letter country code' }) country?: string;
    /** 01 §149 — start from an existing organization. */
    @ApiProperty({ required: false, type: CopyFromOrganizationDto, description: 'Start from an existing organization: the chosen categories are copied into the new one in the background.' })
    @IsOptional() @ValidateNested() @Type(() => CopyFromOrganizationDto) copy_from?: CopyFromOrganizationDto;
}

class ProfileFieldsDto {
    @ApiProperty({ description: 'Given name.', example: 'Anna' }) @IsString() @MaxLength(80) first_name: string;
    @ApiProperty({ description: 'Family name.', example: 'Meyer' }) @IsString() @MaxLength(80) last_name: string;
    @ApiProperty({ description: 'Name shown to others across the app.', example: 'Anna Meyer' }) @IsString() @MaxLength(120) display_name: string;
    @ApiProperty({ description: 'IANA timezone used to show dates and times.', example: 'Europe/Athens' }) @IsString() @MaxLength(64) timezone: string;
    @ApiProperty({ description: 'Locale for number and date formatting.', example: 'en-GB' }) @IsString() @MaxLength(16) locale: string;
    @ApiProperty({ description: 'Interface language code.', example: 'en' }) @IsString() @MaxLength(16) language: string;
    /** Mobile number in E.164 (used for SMS notifications); null removes it. */
    @ApiProperty({ nullable: true, example: '+306912345678', description: 'Mobile number in E.164 format, used for SMS notifications. Send `null` to remove it. Changing it clears its verification.' }) @ValidateIf((_, v) => v !== null) @Matches(/^\+[1-9]\d{6,14}$/, { message: 'Use international format, e.g. +306912345678' }) phone: string | null;
}
class UpdateProfileDto extends PartialType(ProfileFieldsDto) { }

class ChangePasswordDto {
    @ApiProperty({ description: 'Your current password.' }) @IsString() current_password: string;
    @ApiProperty({ description: "New password (8–128 characters). It must also meet the password rules of your organizations' security policies." }) @IsString() @MinLength(8) @MaxLength(128) new_password: string;
}

const meta = (req: any) => ({ ip_address: req.ip ?? null, user_agent: req.headers['user-agent'] ?? null });

@ApiTags('Authentication · Sign-in and session')
@Controller('auth')
export class EmailAuthController {
    constructor(private readonly authService: EmailAuthService) { }

    @Post('email/register')
    @ApiOperation({
        summary: 'Register with email and password',
        description: [
            'Creates a user account and signs it in. Send `organization_name` to create a new agency organization owned by the user (seeded with starter data and tax rates for `country`), or `invitation_token` to join the organization that invited the email address. One of the two is required.',
            '',
            'The response is a session like the one from sign-in: `access_token`, `expires_in` (seconds until the access token expires), `session_id`, the `user`, and `mfa_enrollment_required` / `mfa_required_reason` when the joined organization requires two-step verification.',
            '',
            "When joining through an invitation the password must meet that organization's password policy. Registration is rate limited to 10 attempts per IP address per hour (`429` `rate_limited`).",
            '',
            '**Errors.** `409` `email_taken` when the email already has an account (sign in and accept the invitation instead); `400` `organization_required`; `400` `invitation_not_pending`, `404` `invitation_not_found`, `403` `invitation_email_mismatch` for unusable invitations; `400` `password_policy`; `403` `sso_required` when the email domain must use single sign-on.',
        ].join('\n'),
    })
    @ApiResponse({ status: 201, type: AuthResponse })
    register(@Body() dto: RegisterEmailDto, @Req() req: any) {
        return this.authService.registerWithEmail(dto, meta(req));
    }

    @Post('email/login')
    @HttpCode(200)
    @ApiOperation({
        summary: 'Sign in with email and password',
        description: [
            'Verifies the email and password and opens a session in the user\'s default organization. Send the returned `access_token` as `Authorization: Bearer <token>` on later requests. There is no refresh token: when the token or session expires, sign in again. Session length follows the organization\'s security policy (30 days by default).',
            '',
            '**Two-step verification.** If the user has MFA on, the response is `{ mfa_required: true, mfa_token, mfa_methods, expires_in_seconds }` instead of a session. Exchange the `mfa_token` (valid 5 minutes) at `POST /auth/mfa/verify`.',
            '',
            'A successful session also reports `password_change_required` (the password is older than the policy allows) and `mfa_enrollment_required` (the policy requires MFA and the user has not enrolled; until then only `/auth/*` routes work).',
            '',
            '**Limits and errors.** 30 attempts per IP and 10 per email address every 5 minutes (`429` `rate_limited`). `401` `invalid_credentials`, `403` `user_inactive`, `403` `sso_required` (the domain requires single sign-on), `403` `ip_not_allowed` (network outside the organization\'s allow-list), `403` `country_not_allowed` (country outside the organization\'s allow-list). Failed attempts are audited.',
        ].join('\n'),
    })
    @ApiResponse({ status: 200, type: AuthResponse })
    login(@Body() dto: LoginEmailDto, @Req() req: any) {
        return this.authService.loginWithEmail(dto, meta(req));
    }

    @Get('invitations/:token')
    @ApiParam({ name: 'token', description: 'Invitation token from the invitation link.' })
    @ApiOperation({
        summary: 'Preview an invitation',
        description: [
            'Shows what an invitation is for before the person signs up or signs in. No authentication is needed; the token is the credential.',
            '',
            'Returns the invited `email`, `status` (`EXPIRED` when a pending invitation is past `expires_at`), `audience` (team member or customer portal), the `role` name, the `organization` name and logo, and `has_account`, which tells you whether to send the person to sign in or to register. Customer portal invitations also include the `customer` company and, when the address matches one of its CRM contacts, the `invitee` name for prefilling the sign-up form.',
            '',
            '`404` `invitation_not_found` for an unknown token.',
        ].join('\n'),
    })
    invitation(@Param('token') token: string) {
        return this.authService.invitationPreview(token);
    }

    @Post('invitations/accept')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Accept an invitation',
        description: [
            'Accepts a pending invitation for the signed-in user, whose email must match the invited address. A team invitation creates (or reactivates) the membership with the invited role, branch and team, and makes the organization the default if the user has none; it returns `organization_id` and `membership_id`. A customer portal invitation activates portal access to the customer and returns `portal_membership_id`.',
            '',
            'An invitation works once. **Errors.** `404` `invitation_not_found`; `400` `invitation_not_pending` or `invitation_expired`; `403` `invitation_email_mismatch`; `409` `invitation_not_pending` when a concurrent request used it first. Acceptance is audited as `invitation.accepted`.',
        ].join('\n'),
    })
    accept(@CurrentUser('id') userId: string, @Body() dto: TokenDto) {
        return this.authService.acceptInvitation(userId, dto.token);
    }

    @Get('me')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Get the current session',
        description: [
            'Returns everything a client needs after sign-in, for the organization in the `x-organization-id` header (falling back to the user\'s default organization, then the first active one):',
            '',
            '- `user` (without secrets, with `profile_photo_url`), `appearance` and `preferences`',
            '- `mfa`: whether it is on, required, and whether enrolment is pending',
            '- `organizations` the user is an active member of, and `active_organization` with the membership id and default branch',
            '- `permissions`: the sorted list of effective permission keys in the active organization, plus enabled `modules` and active `branches`',
            '- `customer_memberships` for customer portal access',
            '',
            'Call it again after switching organizations or when permissions change.',
        ].join('\n'),
    })
    me(@CurrentUser('id') userId: string, @Headers('x-organization-id') orgId?: string) {
        return this.authService.me(userId, orgId || null);
    }

    @Patch('me')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Update your profile',
        description: 'Updates the signed-in user\'s name, display name, timezone, locale, language and phone number. Only the fields you send change; the updated user is returned. Changing `phone` clears its verification and is audited as `user.phone_changed`. `409` `phone_taken` when another account already uses the number.',
    })
    updateProfile(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto) {
        return this.authService.updateProfile(userId, dto);
    }

    @Post('me/password')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Change your password',
        description: [
            "Changes the signed-in user's password after checking the current one. The new password must meet the strictest password rules of the user's organizations. Every other session of the user is signed out; the current one stays. The response reports `other_sessions_revoked`.",
            '',
            'Limited to 5 attempts per 15 minutes (`429` `rate_limited`). **Errors.** `400` `invalid_password` when the current password is wrong (audited as a failed change), `400` `password_policy` when the new one breaks the policy.',
        ].join('\n'),
    })
    changePassword(@CurrentUser('id') userId: string, @CurrentUser('session_id') sessionId: string | null, @Body() dto: ChangePasswordDto) {
        return this.authService.changePassword(userId, dto.current_password, dto.new_password, sessionId ?? null);
    }

    @Post('switch-organization/:organizationId')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiParam({ name: 'organizationId', description: 'ID of the organization to make the default (UUID).' })
    @ApiOperation({
        summary: 'Switch organization',
        description: 'Makes another organization the signed-in user\'s default, so new sessions open there, and returns the session bootstrap (same shape as `GET /auth/me`) for it. Send its id in the `x-organization-id` header on later requests. `404` `organization_not_found` unless the user has an active membership in it.',
    })
    switch(@CurrentUser('id') userId: string, @Param('organizationId') organizationId: string) {
        return this.authService.switchOrganization(userId, organizationId);
    }

    @Post('organizations')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Create an organization',
        description: [
            'Creates a new organization owned by the signed-in user, seeds its starter data (and tax rates for `country`), makes it the user\'s default and returns the session bootstrap for it. Audited as `organization.created`.',
            '',
            'With `copy_from`, the new organization starts from an existing one (01 §149): the chosen `categories` (`settings`, `structure`, `roles`, `members`, `crm`, `projects`, `templates`, `docs`, `automation`) are copied in the background. Follow it with `GET /organizations` (`copy.status`, then `copy.result`). Members are invited again; automation rules arrive disabled; financial records, time entries, messages, tickets, files, audit history, integrations and credentials are never copied. The copy is audited as `organization.copied` in both organizations.',
            '',
            '**Errors.** `404` `organization_not_found` when you are not an active member of the source; `403` `copy_not_allowed` without `organizations.organization.copy` there; `403` `copy_category_not_allowed` for a category you cannot read (listed in `categories`). Nothing is created when the request is refused.',
        ].join('\n'),
    })
    createOrganization(@CurrentUser('id') userId: string, @Body() dto: CreateOrganizationDto) {
        return this.authService.createOrganization(userId, dto);
    }

    @Get('sessions')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'List your sessions',
        description: 'Lists the signed-in user\'s active (not revoked, not expired) sessions, newest first, up to 50. Each entry has the browser, device, IP address, user agent, creation and last activity time, and `current: true` for the session making the request. `403` `sessions_hidden_by_policy` when the security policy of any of the user\'s organizations turns off `members_can_view_sessions`.',
    })
    sessions(@CurrentUser('id') userId: string, @CurrentUser('session_id') sessionId: string) {
        return this.authService.sessions(userId, sessionId);
    }

    @Delete('sessions/:id')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiParam({ name: 'id', description: 'ID of the session to revoke (UUID).' })
    @ApiOperation({
        summary: 'Revoke a session',
        description: 'Signs out one of the signed-in user\'s sessions, for example a lost device. Its access token stops working immediately. `404` `session_not_found` when the session does not exist, belongs to someone else or is already revoked; `403` `sessions_hidden_by_policy` like the session list.',
    })
    revoke(@CurrentUser('id') userId: string, @Param('id') id: string) {
        return this.authService.revokeSession(userId, id);
    }

    @Post('logout')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Sign out',
        description: 'Revokes the current session so its access token stops working, and records `user.logout`. For a session opened with single sign-on the response includes `sso_logout_url`: send the browser there so the identity provider ends its session too. Otherwise `sso_logout_url` is `null`.',
    })
    logout(@CurrentUser('id') userId: string, @CurrentUser('session_id') sessionId: string) {
        return this.authService.logout(userId, sessionId);
    }
}
