import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommChannel, CommProviderKind, IntegrationCategory, IntegrationProvider, IntegrationStatus } from 'generated/prisma';
import { deliverEmail, ProviderError } from '@/integrations/notifications/email/email-delivery';
import { createResendDomain, verifyResendDomain } from '@/integrations/notifications/resend/resend-domains';
import { sendTwilioSms } from '@/integrations/notifications/twilio/twilio-sms';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';
import { ResolvedProvider, SendEmailInput, SendSmsInput } from './interfaces/comm-provider.interface';

/** Integration providers that can deliver each channel, and the domain kind recorded on messages. */
const CHANNEL_PROVIDERS: Record<CommChannel, { category: IntegrationCategory; providers: IntegrationProvider[] }> = {
    EMAIL: { category: IntegrationCategory.EMAIL, providers: [IntegrationProvider.RESEND, IntegrationProvider.SENDGRID, IntegrationProvider.SMTP] },
    SMS: { category: IntegrationCategory.SMS, providers: [IntegrationProvider.TWILIO] },
};
const PROVIDER_KIND: Partial<Record<IntegrationProvider, CommProviderKind>> = {
    RESEND: CommProviderKind.RESEND,
    SENDGRID: CommProviderKind.SENDGRID,
    SMTP: CommProviderKind.SMTP,
    TWILIO: CommProviderKind.TWILIO,
};

/** Environment keys used only by PLATFORM-source connections (01 §160, dev/staging convenience rows). */
const PLATFORM_SECRETS: Record<string, Record<string, string>> = {
    RESEND: { api_key: 'RESEND_API_KEY' },
    TWILIO: { account_sid: 'TWILIO_ACCOUNT_SID', auth_token: 'TWILIO_AUTH_TOKEN' },
};

/**
 * Delivery provider adapter for module 11 (bring your own keys): resolves the organization's own
 * IntegrationConnection for the channel (Resend, SendGrid or SMTP for email, Twilio for SMS) and calls the provider.
 * Never reads a provider key from the environment except for connections whose credential_source is PLATFORM.
 */
@Injectable()
export class CommProviderService {
    private readonly logger = new Logger(CommProviderService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) { }

    noProviderReason(channel: CommChannel) {
        return channel === CommChannel.EMAIL
            ? 'No email provider connected. Connect Resend, SendGrid or SMTP in Admin → Integrations.'
            : 'No SMS provider connected. Connect Twilio in Admin → Integrations.';
    }

    /** Connection summary (never secrets) per channel, for the overview / settings screens. */
    async status(organizationId: string) {
        const rows = await this.prisma.integrationConnection.findMany({
            where: { organization_id: organizationId, category: { in: [IntegrationCategory.EMAIL, IntegrationCategory.SMS] }, disconnected_at: null },
            select: { id: true, name: true, provider: true, category: true, status: true, is_default: true, last_error: true, last_used_at: true, config: true, credential_source: true },
            orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
        });
        const pick = (category: IntegrationCategory) => {
            const row = rows.find((r) => r.category === category && r.status === IntegrationStatus.ACTIVE) ?? rows.find((r) => r.category === category);
            if (!row) return { connected: false, reason: this.noProviderReason(category === IntegrationCategory.EMAIL ? CommChannel.EMAIL : CommChannel.SMS) };
            const cfg = (row.config ?? {}) as Record<string, string>;
            return {
                connected: row.status === IntegrationStatus.ACTIVE,
                connection_id: row.id,
                name: row.name,
                provider: row.provider,
                status: row.status,
                last_error: row.last_error,
                last_used_at: row.last_used_at,
                default_from: cfg.default_from ?? cfg.from_number ?? null,
            };
        };
        return { email: pick(IntegrationCategory.EMAIL), sms: pick(IntegrationCategory.SMS) };
    }

    async resolve(organizationId: string, channel: CommChannel, branchId?: string | null): Promise<ResolvedProvider | null> {
        const spec = CHANNEL_PROVIDERS[channel];
        const rows = await this.prisma.integrationConnection.findMany({
            where: {
                organization_id: organizationId,
                category: spec.category,
                provider: { in: spec.providers },
                status: IntegrationStatus.ACTIVE,
                disconnected_at: null,
                OR: [{ branch_id: null }, ...(branchId ? [{ branch_id: branchId }] : [])],
            },
            orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
        });
        // Branch-specific connection wins over an organization-wide one.
        const row = rows.find((r) => branchId && r.branch_id === branchId) ?? rows[0];
        if (!row) return null;
        let secrets: Record<string, string> = {};
        try {
            if (row.credential_source === 'PLATFORM') {
                for (const [field, env] of Object.entries(PLATFORM_SECRETS[row.provider] ?? {})) {
                    const v = this.config.get<string>(env);
                    if (v) secrets[field] = v;
                }
            } else if (row.secret_ciphertext) {
                secrets = decryptJson(row.secret_ciphertext);
            }
        } catch {
            this.logger.warn(`could not decrypt connection ${row.id}`);
            return null;
        }
        return {
            connection_id: row.id,
            connection_name: row.name,
            provider: PROVIDER_KIND[row.provider]!,
            webhook_token: row.webhook_token,
            secrets,
            config: (row.config ?? {}) as Record<string, string>,
        };
    }

    async sendEmail(p: ResolvedProvider, input: SendEmailInput): Promise<{ provider_message_id: string | null }> {
        if (p.provider !== CommProviderKind.RESEND && p.provider !== CommProviderKind.SENDGRID && p.provider !== CommProviderKind.SMTP) throw new ProviderError('This connection cannot send email.', true);
        try {
            const res = await deliverEmail({ provider: p.provider, secrets: p.secrets, config: p.config }, input);
            await this.markUsed(p.connection_id, null);
            return res;
        } catch (error) {
            await this.markUsed(p.connection_id, (error as Error).message);
            throw error instanceof ProviderError ? error : new ProviderError((error as Error).message);
        }
    }

    async sendSms(p: ResolvedProvider, input: SendSmsInput): Promise<{ provider_message_id: string | null }> {
        try {
            const res = await sendTwilioSms(p.secrets, p.config, input);
            await this.markUsed(p.connection_id, null);
            return res;
        } catch (error) {
            await this.markUsed(p.connection_id, (error as Error).message);
            throw error;
        }
    }

    /** Create the sending domain at Resend; returns provider id, DNS records and status. */
    async createDomain(p: ResolvedProvider, domain: string) {
        this.assertResend(p);
        return createResendDomain(p.secrets.api_key, domain);
    }

    async verifyDomain(p: ResolvedProvider, providerDomainId: string) {
        this.assertResend(p);
        return verifyResendDomain(p.secrets.api_key, providerDomainId);
    }

    /** Sending domains (DKIM records, verification) are a Resend feature; with SMTP the mail server's own domain setup applies. */
    private assertResend(p: ResolvedProvider) {
        if (p.provider !== CommProviderKind.RESEND) throw new ProviderError('Sending domains are managed at your mail server when you send through SMTP. Connect Resend to verify domains here.', true);
    }

    private async markUsed(connectionId: string, error: string | null) {
        await this.prisma.integrationConnection
            .update({ where: { id: connectionId }, data: error ? { last_error: error.slice(0, 500), last_error_at: new Date(), last_used_at: new Date() } : { last_used_at: new Date() } })
            .catch(() => undefined);
    }
}
