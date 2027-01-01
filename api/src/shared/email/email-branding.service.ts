import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { organizationLogoUrl } from '@/shared/media/media-urls';
import { EmailBranding, isHexColor, PLATFORM_EMAIL_BRANDING } from './email-layout';

const TTL_MS = 60_000;

/** Organization email context: branding for the layout and the organization's default language. */
export interface OrganizationEmailContext {
    branding: EmailBranding;
    /** Organization default language: the email language when the recipient's own is unknown. */
    language: string;
}

/**
 * Branding of the email layout (shared/email/email-layout.ts) for an organization: 01 §15 organization branding
 * (logo, primary / accent color, email footer) with the 01 §120 branch override on top. Cached for a minute per
 * organization + branch so bulk sends (digests, reminders) read it once.
 */
@Injectable()
export class EmailBrandingService {
    private readonly cache = new Map<string, { at: number; value: Promise<OrganizationEmailContext> }>();

    constructor(private readonly prisma: PrismaService) { }

    /** Platform email (no organization): LogiqDev branding. */
    platform(): EmailBranding {
        return PLATFORM_EMAIL_BRANDING;
    }

    async forOrganization(organizationId: string, branchId?: string | null): Promise<OrganizationEmailContext> {
        const key = `${organizationId}:${branchId ?? ''}`;
        const hit = this.cache.get(key);
        if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
        const value = this.load(organizationId, branchId).catch((error) => {
            this.cache.delete(key);
            throw error;
        });
        this.cache.set(key, { at: Date.now(), value });
        return value;
    }

    private async load(organizationId: string, branchId?: string | null): Promise<OrganizationEmailContext> {
        const [org, branch] = await Promise.all([
            this.prisma.organization.findUniqueOrThrow({
                where: { id: organizationId },
                select: { display_name: true, legal_name: true, logo_key: true, branding: true, contact_email: true, contact_phone: true, website: true, address: true, default_language: true },
            }),
            branchId ? this.prisma.branch.findFirst({ where: { id: branchId, organization_id: organizationId }, select: { branding: true } }) : null,
        ]);
        const b = { ...((org.branding ?? {}) as Record<string, unknown>), ...((branch?.branding ?? {}) as Record<string, unknown>) };
        const addr = (org.address ?? {}) as Record<string, unknown>;
        const address = ['line1', 'street', 'line2', 'postal_code', 'city', 'country'].map((k) => addr[k]).filter((v) => typeof v === 'string' && v).join(', ');
        const name = org.display_name || org.legal_name;
        const footer = (typeof b.email_footer === 'string' && b.email_footer.trim())
            || [org.legal_name !== name ? org.legal_name : null, address, org.contact_email, org.contact_phone].filter(Boolean).join(' · ')
            || null;
        const website = org.website ? (/^https?:\/\//i.test(org.website) ? org.website : `https://${org.website}`) : null;
        return {
            branding: {
                name,
                logo_url: organizationLogoUrl(org.logo_key),
                primary_color: isHexColor(b.primary_color) ? b.primary_color : '#111827',
                accent_color: isHexColor(b.accent_color) ? b.accent_color : null,
                footer,
                website,
            },
            language: org.default_language || 'en',
        };
    }
}
