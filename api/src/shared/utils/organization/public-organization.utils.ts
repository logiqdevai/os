import { Prisma } from 'generated/prisma';
import { organizationLogoUrl } from '@/shared/media/media-urls';
import { PublicOrganization } from '@/shared/interfaces/public-organization.interface';

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The given string keys of a JSON object (blank ones dropped); null when none is set. */
export function jsonStrings<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, string>> | null {
    const r = asRecord(value);
    const out: Partial<Record<K, string>> = {};
    for (const k of keys) {
        const v = str(r[k]);
        if (v) out[k] = v;
    }
    return Object.keys(out).length ? out : null;
}

/** Columns `publicOrganization` needs. */
export const PUBLIC_ORGANIZATION_SELECT = {
    display_name: true, legal_name: true, logo_key: true, logo_dark_key: true, website: true, contact_email: true, contact_phone: true,
    country: true, address: true, tax_identifiers: true, branding: true,
} satisfies Prisma.OrganizationSelect;

type PublicOrganizationRow = Prisma.OrganizationGetPayload<{ select: typeof PUBLIC_ORGANIZATION_SELECT }>;

/** The agency's public details for the footer of customer-facing pages (no internal data). */
export function publicOrganization(org: PublicOrganizationRow): PublicOrganization {
    return {
        name: org.display_name || org.legal_name,
        legal_name: str(org.legal_name),
        logo_url: organizationLogoUrl(org.logo_key),
        logo_dark_url: organizationLogoUrl(org.logo_dark_key),
        website: str(org.website),
        contact_email: str(org.contact_email),
        contact_phone: str(org.contact_phone),
        country: str(org.country),
        address: jsonStrings(org.address, ['line1', 'line2', 'postal_code', 'city', 'region']),
        tax_identifiers: jsonStrings(org.tax_identifiers, ['vat_number', 'registration_number']),
        footer_text: str(asRecord(org.branding).email_footer),
    };
}
