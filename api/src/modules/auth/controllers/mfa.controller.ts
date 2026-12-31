import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { Public } from '@/shared/authorization/decorators/require-permission.decorator';
import { RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { MfaService } from '../mfa/mfa.service';
import { EmailAuthService } from '../services/email.service';

class TotpCodeDto {
    @ApiProperty({ example: '123456', description: 'Current 6-digit code from the authenticator app.' }) @IsString() @Length(6, 8)
    code: string;
}

class MfaFactorDto {
    @ApiProperty({ required: false, example: '123456', description: 'Current code from the authenticator app. Send this or `recovery_code`.' }) @IsOptional() @IsString() @Length(6, 8)
    code?: string;

    @ApiProperty({ required: false, example: 'abcde-fghjk', description: 'One of your recovery codes, used instead of `code`. Each recovery code works once.' }) @IsOptional() @IsString() @MaxLength(24)
    recovery_code?: string;
}

class MfaVerifyDto extends MfaFactorDto {
    @ApiProperty({ description: '`mfa_token` returned by `POST /auth/email/login` or `POST /auth/sso/exchange`. Valid for 5 minutes.' }) @IsString() @MaxLength(2000)
    mfa_token: string;
}

const meta = (req: { ip?: string; headers: Record<string, string | string[] | undefined> }) => ({ ip_address: req.ip ?? null, user_agent: (req.headers['user-agent'] as string) ?? null });

/** Personal factors are managed by the person themselves, signed in with a user session (not an API key). */
function assertUser(principal: RequestPrincipal) {
    if (principal?.kind !== 'user') throw new ForbiddenException({ message: 'Two-step verification is managed with a user session', code: 'user_session_required' });
    return principal.id as string;
}

/**
 * Two-step verification (01 §74): TOTP enrolment with recovery codes, and the second sign-in step.
 * Self-service: no organization permission (the person's own factors), so these routes work while the security
 * policy still blocks the rest of the API for someone who must enrol.
 */
@ApiTags('Authentication · MFA')
@Controller('auth/mfa')
export class MfaController {
    constructor(
        private readonly mfa: MfaService,
        private readonly auth: EmailAuthService,
    ) { }

    @Post('verify')
    @Public()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Complete sign-in with a verification code',
        description: [
            'Second step of sign-in for users with two-step verification. Send the `mfa_token` from the first step together with a `code` from the authenticator app or a `recovery_code`. On success the response is the normal session (same shape as `POST /auth/email/login`), plus `recovery_codes_remaining` when a recovery code was used.',
            '',
            'Each TOTP code works once (replays are refused) and each recovery code is burned when used. Sessions started with single sign-on keep their identity provider link for single logout.',
            '',
            '**Limits and errors.** 30 attempts per IP address and 6 per user every 5 minutes (`429` `rate_limited`). `401` `mfa_challenge_expired` when the token is older than 5 minutes, `401` `mfa_challenge_invalid`, `400` `mfa_code_required`, `400` `invalid_mfa_code`, `403` `user_inactive`. Failed codes are audited.',
        ].join('\n'),
    })
    verify(@Body() dto: MfaVerifyDto, @Req() req: any) {
        return this.auth.completeMfaLogin(dto, meta(req));
    }

    @Get()
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Get your two-step verification status',
        description: 'Returns whether two-step verification is `enabled`, the authenticator factor (`verified_at`, `last_used_at`), how many recovery codes are left (`total`, `remaining`), and whether the organization in `x-organization-id` requires MFA (`required`, `required_reason`). Requires a user session; API keys get `403` `user_session_required`.',
    })
    status(@CurrentUser() principal: RequestPrincipal, @Headers('x-organization-id') orgId?: string) {
        return this.mfa.status(assertUser(principal), orgId || null);
    }

    @Post('totp/setup')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Start authenticator setup',
        description: [
            'Generates a new TOTP secret for the signed-in user and returns it with an `otpauth://` URI to show as a QR code, plus the `issuer` and `account` labels. Nothing is switched on yet: confirm with a code at `POST /auth/mfa/totp/confirm`. Calling it again replaces a pending secret.',
            '',
            'Limited to 10 calls per 10 minutes. `409` `mfa_already_enabled` when MFA is already on (turn it off first to move to a new authenticator); `403` `user_session_required` for API keys.',
        ].join('\n'),
    })
    setup(@CurrentUser() principal: RequestPrincipal) {
        return this.mfa.startTotp(assertUser(principal));
    }

    @Post('totp/confirm')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Confirm authenticator setup',
        description: [
            'Checks the first code from the authenticator app and turns two-step verification on. The response contains 10 `recovery_codes`; they are shown only this once, so store them safely. Audited as `user.mfa_enabled` in each of the user\'s organizations.',
            '',
            'Limited to 6 attempts per 5 minutes. **Errors.** `400` `mfa_setup_not_started`, `400` `invalid_mfa_code` (check the phone\'s clock), `409` `mfa_already_enabled`.',
        ].join('\n'),
    })
    confirm(@CurrentUser() principal: RequestPrincipal, @Body() dto: TotpCodeDto) {
        return this.mfa.confirmTotp(assertUser(principal), dto.code);
    }

    @Post('recovery-codes')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Regenerate recovery codes',
        description: 'Replaces all recovery codes with 10 new ones after checking a current authenticator `code` (or an unused `recovery_code`). The old codes stop working at once; the new ones are returned only in this response. Audited as `user.mfa_recovery_codes_regenerated`. `400` `invalid_mfa_code` or `mfa_code_required`; `429` `rate_limited` after 6 attempts in 5 minutes.',
    })
    regenerate(@CurrentUser() principal: RequestPrincipal, @Body() dto: MfaFactorDto) {
        return this.mfa.regenerateRecoveryCodes(assertUser(principal), dto);
    }

    @Post('disable')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @HttpCode(200)
    @ApiOperation({
        summary: 'Turn off two-step verification',
        description: [
            'Removes the authenticator and all recovery codes after checking a current `code` (or a `recovery_code`), and returns `{ enabled: false }`. Audited as `user.mfa_disabled`.',
            '',
            '`403` `mfa_required_by_policy` while any organization (or customer portal) the user belongs to requires MFA; an administrator can still reset it. `400` `invalid_mfa_code` for a wrong code.',
        ].join('\n'),
    })
    disable(@CurrentUser() principal: RequestPrincipal, @Body() dto: MfaFactorDto) {
        return this.mfa.disable(assertUser(principal), dto);
    }
}
