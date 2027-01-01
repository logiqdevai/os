import { Injectable } from '@nestjs/common';
import { ContractPartyType, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { jsonStrings } from '@/shared/utils/organization/public-organization.utils';
import { PartyDto } from './dto/contract.dto';

const ADDRESS_KEYS = ['line1', 'line2', 'postal_code', 'city', 'region', 'country'] as const;
const blank = (v: string | null | undefined) => !v || !v.trim();

/**
 * Registration number, VAT number and address of contract parties, filled where left blank: our own party (`AGENCY`)
 * from the organization profile (Admin → Organization: tax identifiers, address), every other party from its CRM
 * company (`company_id`, else the company of a contact signatory). Values typed on the party always win.
 */
@Injectable()
export class ContractPartyDefaultsService {
    constructor(private readonly prisma: PrismaService) { }

    async fill(organizationId: string, parties: PartyDto[]): Promise<PartyDto[]> {
        const needs = (p: PartyDto) => blank(p.registration_number) || blank(p.vat_number) || !p.address;
        if (!parties.some(needs)) return parties;
        const contactIds = parties.filter((p) => !p.company_id).flatMap((p) => (p.signatories ?? []).map((s) => s.contact_id)).filter(Boolean) as string[];
        const contacts = contactIds.length
            ? await this.prisma.crmContact.findMany({ where: { id: { in: contactIds }, organization_id: organizationId, company_id: { not: null } }, select: { id: true, company_id: true } })
            : [];
        const companyOf = (p: PartyDto) => p.company_id ?? (p.signatories ?? []).map((s) => contacts.find((c) => c.id === s.contact_id)?.company_id).find(Boolean) ?? null;
        const companyIds = [...new Set(parties.map(companyOf).filter(Boolean))] as string[];
        const [org, companies] = await Promise.all([
            parties.some((p) => p.party_type === ContractPartyType.AGENCY)
                ? this.prisma.organization.findUnique({ where: { id: organizationId }, select: { tax_identifiers: true, address: true, country: true } })
                : null,
            companyIds.length
                ? this.prisma.crmCompany.findMany({ where: { id: { in: companyIds }, organization_id: organizationId }, select: { id: true, registration_number: true, vat_number: true, address: true } })
                : [],
        ]);
        return parties.map((p) => {
            if (!needs(p)) return p;
            let source: { registration_number?: string | null; vat_number?: string | null; address?: Prisma.JsonValue | null } | null = null;
            if (p.party_type === ContractPartyType.AGENCY && org) {
                const ids = jsonStrings(org.tax_identifiers, ['vat_number', 'registration_number']);
                const address = jsonStrings(org.address, ADDRESS_KEYS);
                source = { registration_number: ids?.registration_number, vat_number: ids?.vat_number, address: address ? { ...address, ...(org.country && !address.country && { country: org.country }) } : null };
            } else {
                const companyId = companyOf(p);
                source = companies.find((c) => c.id === companyId) ?? null;
            }
            if (!source) return p;
            return {
                ...p,
                ...(!p.company_id && p.party_type !== ContractPartyType.AGENCY && companyOf(p) && { company_id: companyOf(p)! }),
                registration_number: blank(p.registration_number) ? source.registration_number || undefined : p.registration_number,
                vat_number: blank(p.vat_number) ? source.vat_number || undefined : p.vat_number,
                address: p.address ?? (source.address && typeof source.address === 'object' && !Array.isArray(source.address) ? (source.address as Record<string, unknown>) : undefined),
            };
        });
    }
}
