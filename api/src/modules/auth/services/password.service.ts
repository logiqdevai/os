import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ResendMailService } from '@/integrations/notifications/resend/services/resend-mail.service';
import { EmailConfig } from '@/integrations/notifications/config/email.config';
import { AppUrls } from '@/shared/config/app-urls';
import { PLATFORM_EMAIL_BRANDING, renderEmail } from '@/shared/email/email-layout';
import { ForgotPasswordDto } from '../dto/forgot-password.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { SecurityPolicyService } from '../../admin/security/security-policy.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EmailAuthService } from './email.service';

const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1000;

@Injectable()
export class PasswordService {
    private readonly logger = new Logger(PasswordService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly mailService: ResendMailService,
        private readonly securityPolicy: SecurityPolicyService,
        private readonly audit: AuditService,
        private readonly auth: EmailAuthService,
    ) { }

    /**
     * Always answers the same, and does the work after responding, so neither the body nor the timing reveals
     * whether the email has an account.
     */
    async forgotPassword(dto: ForgotPasswordDto) {
        const email = dto.email.trim().toLowerCase();
        setImmediate(async () => {
            try {
                const user = await this.prisma.user.findUnique({ where: { email } });
                if (!user?.password || user.status !== 'ACTIVE') return;

                const token = randomBytes(32).toString('hex');
                await this.prisma.$transaction([
                    // Only the newest link works.
                    this.prisma.passwordResetToken.updateMany({ where: { user_uuid: user.id, used_at: null }, data: { used_at: new Date() } }),
                    this.prisma.passwordResetToken.create({ data: { token_hash: this.hashToken(token), user_uuid: user.id, expires_at: new Date(Date.now() + RESET_TOKEN_EXPIRY_MS) } }),
                ]);
                const { html, text } = renderEmail(PLATFORM_EMAIL_BRANDING, user.language, {
                    heading: 'Reset your password',
                    paragraphs: ['We received a request to reset your password. Click the button below to choose a new one.'],
                    note: 'This link expires in 1 hour. If you did not request a password reset, you can safely ignore this email.',
                }, { label: 'Reset password', url: AppUrls.resetPassword(token) });
                await this.mailService.sendEmail({ to: user.email, from: EmailConfig.from, subject: 'Reset your password', html, text });
                await this.audit.record(null, 'user.password_reset_requested', { resource_type: 'user', resource_id: user.id });
            } catch (error) {
                this.logger.warn(`password reset email not sent: ${(error as Error).message}`);
            }
        });

        return {
            message: 'If an account with that email exists, a password reset link has been sent.',
        };
    }

    /**
     * Single use and expiring: the token is claimed atomically (a second use, or a concurrent one, fails), and the
     * password change signs out every session of the user.
     */
    async resetPassword(dto: ResetPasswordDto, meta: { ip_address?: string | null } = {}) {
        const tokenHash = this.hashToken(dto.token);
        const resetToken = await this.prisma.passwordResetToken.findUnique({ where: { token_hash: tokenHash } });

        if (!resetToken || resetToken.used_at || resetToken.expires_at < new Date()) {
            await this.audit.record(null, 'user.password_reset_failed', {
                resource_type: 'user',
                resource_id: resetToken?.user_uuid ?? null,
                outcome: 'FAILURE',
                metadata: { reason: !resetToken ? 'unknown_token' : resetToken.used_at ? 'token_used' : 'token_expired', ip: meta.ip_address ?? null },
            });
            throw new BadRequestException({ message: 'Invalid or expired reset token', code: 'invalid_reset_token' });
        }

        // Strictest rules of the user's organizations (01 §73).
        this.securityPolicy.assertPassword(dto.password, await this.securityPolicy.passwordRulesForUser(resetToken.user_uuid));
        const hashedPassword = await bcrypt.hash(dto.password, 10);

        await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.passwordResetToken.updateMany({ where: { id: resetToken.id, used_at: null, expires_at: { gt: new Date() } }, data: { used_at: new Date() } });
            if (!claimed.count) throw new BadRequestException({ message: 'Invalid or expired reset token', code: 'invalid_reset_token' });
            await tx.user.update({ where: { id: resetToken.user_uuid }, data: { password: hashedPassword, password_changed_at: new Date() } });
            await tx.passwordResetToken.updateMany({ where: { user_uuid: resetToken.user_uuid, used_at: null }, data: { used_at: new Date() } });
        });

        const revoked = await this.auth.revokeUserSessions(resetToken.user_uuid, null, 'password_reset');
        await this.audit.record(null, 'user.password_reset', { resource_type: 'user', resource_id: resetToken.user_uuid, metadata: { sessions_revoked: revoked, ip: meta.ip_address ?? null } });

        return { message: 'Password has been reset successfully' };
    }

    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }
}
