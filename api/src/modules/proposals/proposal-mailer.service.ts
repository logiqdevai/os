import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgMailService } from '@/modules/communications/delivery/org-mail.service';
import { EmailBrandingService } from '@/shared/email/email-branding.service';
import { renderEmail } from '@/shared/email/email-layout';
import { appBaseUrl } from '@/shared/config/app-urls';

/**
 * Customer-facing proposal emails, sent through the organization's own email connection (Resend or SMTP, Admin → Integrations)
 * from its from address. Without one `enabled()` is false and callers return the public link instead of sending
 * (the delivery is recorded as FAILED with the reason).
 */
@Injectable()
export class ProposalMailer {
    private readonly logger = new Logger(ProposalMailer.name);

    constructor(
        private readonly config: ConfigService,
        private readonly mail: OrgMailService,
        private readonly branding: EmailBrandingService,
    ) { }

    enabled(organizationId: string, branchId?: string | null) {
        return this.mail.available(organizationId, branchId);
    }

    appUrl(path: string) {
        const base = appBaseUrl(this.config);
        return `${base}${path}`;
    }

    /**
     * Throws on failure so the caller can record the delivery as FAILED. The paragraphs are the email's content; the shared
     * branded layout (shared/email) wraps them in the organization's (or branch's) branding, in `language` (the proposal's).
     */
    async send(organizationId: string, to: string, subject: string, paragraphs: string[], cta?: { label: string; url: string }, opts: { branchId?: string | null; fromName?: string | null; language?: string | null } = {}) {
        const { branding, language } = await this.branding.forOrganization(organizationId, opts.branchId);
        const { html, text } = renderEmail(branding, opts.language ?? language, { paragraphs }, cta);
        try {
            await this.mail.send(organizationId, { to, subject, html, text, from_name: opts.fromName ?? branding.name }, { branchId: opts.branchId });
        } catch (error) {
            this.logger.warn(`proposal email to ${to} failed: ${(error as Error).message}`);
            throw error;
        }
    }
}
