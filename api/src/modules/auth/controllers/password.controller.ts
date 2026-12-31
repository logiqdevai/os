import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PasswordService } from '../services/password.service';
import { AuthRateLimitService } from '../mfa/auth-rate-limit.service';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';

@ApiTags('Authentication · Password reset')
@Controller('auth')
export class PasswordController {
    constructor(
        private readonly passwordService: PasswordService,
        private readonly rateLimit: AuthRateLimitService,
    ) { }

    @Post('forgot-password')
    @ApiOperation({
        summary: 'Request a password reset email',
        description: [
            'Sends a password reset link to the email address if it belongs to an active account with a password. The answer is always the same message, and the work happens after responding, so neither the body nor the timing reveals whether the account exists.',
            '',
            'The link is valid for 1 hour, and requesting a new one invalidates earlier links. Accounts that sign in only with single sign-on get no email. Limited to 10 requests per IP address per 15 minutes (`429` `rate_limited`).',
        ].join('\n'),
    })
    @ApiBody({ type: ForgotPasswordDto })
    @ApiResponse({
        status: 200,
        description: 'Password reset email sent if account exists',
    })
    async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: { ip?: string }) {
        await this.rateLimit.consume(`forgot-password:${req.ip ?? 'unknown'}`, 10, 900);
        return this.passwordService.forgotPassword(dto);
    }

    @Post('reset-password')
    @ApiOperation({
        summary: 'Reset a password',
        description: [
            "Sets a new password using the token from the reset email. The token works once and expires after 1 hour. The new password must meet the strictest password rules of the user's organizations.",
            '',
            'On success every session of the user is signed out, all other outstanding reset links stop working, and `user.password_reset` is audited. Limited to 20 attempts per IP address per 15 minutes.',
            '',
            '**Errors.** `400` `invalid_reset_token` for an unknown, used or expired token; `400` `password_policy` when the password breaks the policy; `429` `rate_limited`.',
        ].join('\n'),
    })
    @ApiBody({ type: ResetPasswordDto })
    @ApiResponse({
        status: 200,
        description: 'Password reset successfully',
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid or expired reset token',
    })
    async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: { ip?: string }) {
        await this.rateLimit.consume(`reset-password:${req.ip ?? 'unknown'}`, 20, 900);
        return this.passwordService.resetPassword(dto, { ip_address: req.ip ?? null });
    }
}
