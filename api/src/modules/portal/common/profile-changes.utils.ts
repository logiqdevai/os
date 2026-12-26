import { BadRequestException } from '@nestjs/common';
import { PortalProfileChangeTarget, Prisma } from 'generated/prisma';

/** CRM fields a customer may propose to change (07 §2). Anything else is rejected. */
export const COMPANY_EDITABLE = ['name', 'legal_name', 'website', 'email', 'phone', 'vat_number', 'tax_id', 'registration_number', 'address'] as const;
export const CONTACT_EDITABLE = ['first_name', 'last_name', 'job_title', 'email', 'phone', 'mobile'] as const;
/** Billing profile fields (08 "Customer Billing") a customer may propose to change; the same ones /billing/customers/:id shows. */
export const BILLING_EDITABLE = ['legal_name', 'billing_email', 'vat_number', 'tax_id', 'billing_address'] as const;
/** Address lines a customer may send for `address` / `billing_address` (country = ISO 3166-1 alpha-2). */
const ADDRESS_KEYS = ['line1', 'line2', 'postal_code', 'city', 'region', 'country'] as const;
const OBJECT_FIELDS = ['address', 'billing_address'];

export const EDITABLE_FIELDS: Record<PortalProfileChangeTarget, readonly string[]> = {
    COMPANY: COMPANY_EDITABLE,
    CONTACT: CONTACT_EDITABLE,
    BILLING_PROFILE: BILLING_EDITABLE,
};

export type ChangeSet = Record<string, { from: unknown; to: unknown }>;

/** An address object with only the known lines, trimmed; null when empty. */
function cleanAddress(field: string, v: unknown): Record<string, string> | null {
    if (v === null) return null;
    if (typeof v !== 'object' || Array.isArray(v)) throw new BadRequestException({ message: `Field "${field}" must be an address`, code: 'profile_field_invalid' });
    const out: Record<string, string> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        if (!(ADDRESS_KEYS as readonly string[]).includes(k)) throw new BadRequestException({ message: `Unknown address line "${k}"`, code: 'profile_field_invalid' });
        if (x === null || x === undefined || x === '') continue;
        if (typeof x !== 'string' || x.length > 200) throw new BadRequestException({ message: `Address line "${k}" is not valid`, code: 'profile_field_invalid' });
        out[k] = k === 'country' ? x.trim().toUpperCase().slice(0, 2) : x.trim();
    }
    return Object.keys(out).length ? out : null;
}

/** Build the `{ field: { from, to } }` diff for the allowed fields; throws on unknown fields. */
export function buildChangeSet(current: Record<string, unknown>, proposed: Record<string, unknown>, allowed: readonly string[]): ChangeSet {
    const out: ChangeSet = {};
    for (const [k, raw] of Object.entries(proposed)) {
        if (!allowed.includes(k)) throw new BadRequestException({ message: `Field "${k}" cannot be changed from the portal`, code: 'profile_field_not_allowed' });
        let v = raw;
        if (OBJECT_FIELDS.includes(k)) v = cleanAddress(k, raw);
        else {
            if (v !== null && typeof v !== 'string') throw new BadRequestException({ message: `Field "${k}" must be text`, code: 'profile_field_invalid' });
            if (typeof v === 'string' && v.length > 500) throw new BadRequestException({ message: `Field "${k}" is too long`, code: 'profile_field_invalid' });
            if (typeof v === 'string') v = v.trim() || null;
        }
        if (JSON.stringify(current[k] ?? null) !== JSON.stringify(v ?? null)) out[k] = { from: current[k] ?? null, to: v ?? null };
    }
    if (!Object.keys(out).length) throw new BadRequestException({ message: 'Nothing changed', code: 'profile_no_changes' });
    return out;
}

/**
 * Write an approved / auto-applied change to its record: the CRM Company or Contact (owned by 02), or the company's
 * BillingProfile (owned by 08; created from the change and the company when the company has none yet).
 */
export async function applyChangeSet(
    tx: Prisma.TransactionClient,
    req: { organization_id: string; company_id: string; contact_id: string | null; target: PortalProfileChangeTarget; changes: Prisma.JsonValue },
) {
    const changes = (req.changes ?? {}) as ChangeSet;
    const allowed = EDITABLE_FIELDS[req.target];
    const data = Object.fromEntries(Object.entries(changes).filter(([k]) => allowed.includes(k)).map(([k, v]) => [k, OBJECT_FIELDS.includes(k) && v.to === null ? Prisma.DbNull : v.to]));
    if (req.target === 'CONTACT') {
        if (!req.contact_id) return;
        await tx.crmContact.updateMany({ where: { id: req.contact_id, organization_id: req.organization_id }, data: data as Prisma.CrmContactUpdateManyMutationInput });
    } else if (req.target === 'COMPANY') {
        await tx.crmCompany.updateMany({ where: { id: req.company_id, organization_id: req.organization_id }, data: data as Prisma.CrmCompanyUpdateManyMutationInput });
    } else {
        // A changed VAT id has to be checked again (same rule as BillingProfilesService.update).
        const vat = 'vat_number' in data ? { vat_validation_status: 'UNKNOWN' as const, vat_validated_at: null } : {};
        const existing = await tx.billingProfile.findFirst({ where: { organization_id: req.organization_id, company_id: req.company_id }, select: { id: true } });
        if (existing) {
            await tx.billingProfile.update({ where: { id: existing.id }, data: { ...(data as Prisma.BillingProfileUpdateInput), ...vat } });
        } else {
            const [company, org] = await Promise.all([
                tx.crmCompany.findFirstOrThrow({ where: { id: req.company_id, organization_id: req.organization_id }, select: { name: true, legal_name: true, currency: true } }),
                tx.organization.findUniqueOrThrow({ where: { id: req.organization_id }, select: { default_currency: true } }),
            ]);
            await tx.billingProfile.create({
                data: {
                    ...(data as Omit<Prisma.BillingProfileUncheckedCreateInput, 'organization_id' | 'company_id' | 'legal_name' | 'currency'>),
                    organization_id: req.organization_id,
                    company_id: req.company_id,
                    legal_name: (typeof data.legal_name === 'string' && data.legal_name) || company.legal_name || company.name,
                    currency: (company.currency ?? org.default_currency ?? 'EUR').toUpperCase(),
                },
            });
        }
    }
}
