import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { MEMBER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { pdfDate } from '@/shared/services/pdf/utils/pdf-format.utils';
import { personName } from './utils/person-name.utils';

/**
 * 03 — values of the `{{variables}}` in proposal sections and payment terms. Sending stores them on the version
 * (`ProposalVersion.variables`), so a sent version always shows what the customer received; drafts (PDF preview)
 * resolve them live from the proposal. Filling is done by the shared renderer (`fillTemplateVariables`).
 */
@Injectable()
export class ProposalVariablesService {
    constructor(private readonly prisma: PrismaService) { }

    async resolve(organizationId: string, proposalId: string, validUntil: Date | null): Promise<Record<string, string>> {
        const p = await this.prisma.proposal.findFirstOrThrow({
            where: { id: proposalId, organization_id: organizationId },
            include: { company: { select: { name: true } }, contact: { select: { first_name: true, last_name: true, email: true } }, owner: { select: MEMBER_SUMMARY_SELECT }, organization: { select: { display_name: true } } },
        });
        const project = p.project_id ? await this.prisma.project.findFirst({ where: { id: p.project_id, organization_id: organizationId }, select: { name: true } }) : null;
        const contactName = p.contact ? `${p.contact.first_name} ${p.contact.last_name ?? ''}`.trim() : '';
        const owner = p.owner ? personName(p.owner.user) : '';
        return {
            'organization.name': p.organization.display_name,
            'company.name': p.company?.name ?? '',
            'customer.name': p.company?.name ?? '',
            'contact.name': contactName,
            'contact.first_name': p.contact?.first_name ?? '',
            'contact.email': p.contact?.email ?? '',
            'proposal.number': p.number,
            'proposal.title': p.title,
            // Dates read naturally in the proposal's language ("31 Ιαν 2027").
            'proposal.valid_until': validUntil ? pdfDate(validUntil, p.language) : '',
            'proposal.owner': owner,
            'project.name': project?.name ?? '',
            'project.manager': owner,
        };
    }
}
