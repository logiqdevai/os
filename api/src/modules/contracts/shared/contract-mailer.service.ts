import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrgMailService } from '@/modules/communications/delivery/org-mail.service';
import { escapeHtml } from '@/shared/utils/html/escape-html.utils';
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
    ) { }

    configured(organizationId: string) {
        return this.mail.available(organizationId);
    }

    appUrl(path: string) {
        const base = appBaseUrl(this.config);
        return `${base}${path}`;
    }

    async send(organizationId: string, to: string, subject: string, lines: string[], cta?: { label: string; url: string }): Promise<boolean> {
        const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#1f2328">${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}${cta ? `<p><a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:10px 16px;background:#1f2328;color:#fff;border-radius:6px;text-decoration:none">${escapeHtml(cta.label)}</a></p><p style="font-size:12px;color:#57606a">${escapeHtml(cta.url)}</p>` : ''}</div>`;
        try {
            await this.mail.send(organizationId, { to, subject, html, text: [...lines, cta ? `${cta.label}: ${cta.url}` : ''].join('\n\n') });
            return true;
        } catch (error) {
            this.logger.warn(`email to ${to} failed: ${(error as Error).message}`);
            return false;
        }
    }
}
