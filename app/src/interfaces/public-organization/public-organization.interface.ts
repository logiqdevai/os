/**
 * The agency's public details (from /admin/profile and /admin/branding) that customer-facing pages show in their footer:
 * client portal, public proposal (/p/:token), e-signing (/sign/:token), booking pages. API `shared/utils/organization`.
 */
export interface PublicOrganization {
    /** Display name. */
    name: string;
    legal_name: string | null;
    logo_url: string | null;
    logo_dark_url: string | null;
    website: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    /** ISO 3166-1 alpha-2. */
    country: string | null;
    address: { line1?: string; line2?: string; postal_code?: string; city?: string; region?: string } | null;
    tax_identifiers: { vat_number?: string; registration_number?: string } | null;
    /** Footer text from /admin/branding. */
    footer_text: string | null;
}

/** Captions of the tax identifiers in the footer, in the document's language (API `publicFooterLabels`, returned as `footer_labels`). */
export interface PublicFooterLabels {
    vat: string;
    registration: string;
}
