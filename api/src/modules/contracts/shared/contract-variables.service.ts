import { Injectable } from '@nestjs/common';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { fillTemplateVariables } from '@/shared/utils/templates/template-variables.utils';
import { contractVariables } from './contracts.utils';

type VariableMap = Record<string, string | null | undefined>;

/**
 * `{{…}}` placeholders of contract text, filled with the one shared renderer (`shared/utils/templates`, which also repairs
 * placeholders the rich text editor auto-linked). Used wherever contract text is shown or printed: the draft fill before
 * approval, the PDF, the signing page and the customer portal, so none of them shows a raw `{{contract.start_date}}`.
 */
@Injectable()
export class ContractVariablesService {
    constructor(private readonly prisma: PrismaService) { }

    /**
     * Values for one contract: the record's current details (dates, value, parties) over the values stored on the version
     * (`ContractVersion.variables`, custom ones given at creation). Empty current values never hide a stored one.
     */
    async forContract(contractId: string, versionVariables?: Prisma.JsonValue | null): Promise<VariableMap> {
        const c = await this.prisma.contract.findUniqueOrThrow({ where: { id: contractId } });
        const [org, company] = await Promise.all([
            this.prisma.organization.findUniqueOrThrow({ where: { id: c.organization_id }, select: { legal_name: true, display_name: true } }),
            c.primary_company_id ? this.prisma.crmCompany.findFirst({ where: { id: c.primary_company_id, organization_id: c.organization_id }, select: { name: true, legal_name: true } }) : null,
        ]);
        const vars: VariableMap = { ...((versionVariables && typeof versionVariables === 'object' && !Array.isArray(versionVariables) ? versionVariables : {}) as VariableMap) };
        for (const [k, v] of Object.entries(contractVariables(c, org, company))) if (v) vars[k] = v;
        return vars;
    }

    /** The sections with their placeholders filled (bodies only; titles and everything else untouched). */
    async fillSections<T extends { body: string | null }>(contractId: string, sections: T[], versionVariables?: Prisma.JsonValue | null): Promise<T[]> {
        if (!sections.some((s) => s.body?.includes('{{'))) return sections;
        const vars = await this.forContract(contractId, versionVariables);
        return sections.map((s) => ({ ...s, body: fillTemplateVariables(s.body, vars) }));
    }
}
