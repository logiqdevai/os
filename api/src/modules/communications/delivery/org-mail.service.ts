import { Injectable } from '@nestjs/common';
import { CommChannel } from 'generated/prisma';
import { formatFrom, ProviderError } from '@/integrations/notifications/email/email-delivery';
import { CommProviderService } from './comm-provider.service';

export interface OrgMail {
    to: string;
    subject: string;
    html?: string | null;
    text?: string | null;
    /** Display name used when the connection's from address has none (e.g. the organization name). */
    from_name?: string | null;
    reply_to?: string | null;
}

/**
 * One-off emails an organization sends outside the Communication Center queue: member and portal invitations,
 * proposal and contract emails, signing codes. Always goes through the organization's default email connection
 * (Resend or SMTP, Admin → Integrations) and its from address. There is no platform fallback: without a connection
 * `available()` is false and callers hand the link to staff instead.
 */
@Injectable()
export class OrgMailService {
    constructor(private readonly providers: CommProviderService) { }

    /** True when the organization can send email now (active connection with a from address). */
    async available(organizationId: string, branchId?: string | null): Promise<boolean> {
        const provider = await this.providers.resolve(organizationId, CommChannel.EMAIL, branchId);
        return !!provider?.config.default_from;
    }

    /** Sends one email. Throws ProviderError (with a message staff can act on) when it cannot be sent. */
    async send(organizationId: string, mail: OrgMail, opts: { branchId?: string | null } = {}): Promise<{ provider_message_id: string | null }> {
        const provider = await this.providers.resolve(organizationId, CommChannel.EMAIL, opts.branchId);
        if (!provider) throw new ProviderError(this.providers.noProviderReason(CommChannel.EMAIL), true);
        const from = provider.config.default_from;
        if (!from) throw new ProviderError('The email connection has no from address. Set it in Admin → Integrations.', true);
        return this.providers.sendEmail(provider, {
            from: formatFrom(from, mail.from_name),
            to: mail.to,
            subject: mail.subject,
            html: mail.html,
            text: mail.text,
            reply_to: mail.reply_to,
        });
    }
}
