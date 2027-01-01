import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgMailService } from '@/modules/communications/delivery/org-mail.service';
import { EmailBrandingService } from '@/shared/email/email-branding.service';
import { renderEmail } from '@/shared/email/email-layout';
import { appBaseUrl } from '@/shared/config/app-urls';

/**
 * Outbound email for the signing flow, sent through the organization's own email connection (Resend or SMTP,
 * Admin → Integrations) from its from address. Without one `send` reports `false` so callers return the link /
 * dev code to staff instead (never fails the request).
 */
@Injectable()
export class ContractMailerService {
    private readonly logger = new Logger(ContractMailerService.name);

    constructor(
        private readonly config: ConfigService,
        private readonly mail: OrgMailService,
        private readonly branding: EmailBrandingService,
    ) { }

    configured(organizationId: string) {
        return this.mail.available(organizationId);
    }

    appUrl(path: string) {
        const base = appBaseUrl(this.config);
        return `${base}${path}`;
    }

    /** The sender's name as the emails show it (branding name, cached by EmailBrandingService). */
    async organizationName(organizationId: string): Promise<string> {
        return (await this.branding.forOrganization(organizationId)).branding.name;
    }

    /** The lines are the email's content; the shared branded layout (shared/email) wraps them, in `language` (the contract's). */
    async send(organizationId: string, to: string, subject: string, lines: string[], cta?: { label: string; url: string }, opts: { language?: string | null } = {}): Promise<boolean> {
        try {
            const { branding, language } = await this.branding.forOrganization(organizationId);
            const { html, text } = renderEmail(branding, opts.language ?? language, { paragraphs: lines }, cta);
            await this.mail.send(organizationId, { to, subject, html, text, from_name: branding.name });
            return true;
        } catch (error) {
            this.logger.warn(`email to ${to} failed: ${(error as Error).message}`);
            return false;
        }
    }
}
