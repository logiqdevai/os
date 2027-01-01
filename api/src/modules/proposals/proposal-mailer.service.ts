import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgMailService } from '@/modules/communications/delivery/org-mail.service';
import { escapeHtml } from '../../shared/utils/html/escape-html.utils';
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
    ) { }

    enabled(organizationId: string, branchId?: string | null) {
        return this.mail.available(organizationId, branchId);
    }

    appUrl(path: string) {
        const base = appBaseUrl(this.config);
        return `${base}${path}`;
    }

    /** Throws on failure so the caller can record the delivery as FAILED. */
    async send(organizationId: string, to: string, subject: string, paragraphs: string[], cta?: { label: string; url: string }, opts: { branchId?: string | null; fromName?: string | null } = {}) {
        const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`).join('');
        const button = cta
            ? `<p style="margin:22px 0"><a href="${cta.url}" style="background:#111827;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(cta.label)}</a></p><p style="font-size:12px;color:#6b7280">Or open: ${cta.url}</p>`
            : '';
        const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:14px;color:#111827;max-width:560px">${body}${button}</div>`;
        try {
            await this.mail.send(organizationId, { to, subject, html, text: [...paragraphs, cta ? `${cta.label}: ${cta.url}` : ''].join('\n\n'), from_name: opts.fromName }, { branchId: opts.branchId });
        } catch (error) {
            this.logger.warn(`proposal email to ${to} failed: ${(error as Error).message}`);
            throw error;
        }
    }
}
