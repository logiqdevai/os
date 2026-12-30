import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { companyScopeWhere, contactScopeWhere, dealScopeWhere, leadScopeWhere } from '@/modules/crm/common/crm-scope.utils';

/**
 * 06 §13 / 02 §14 — sales follow-ups are Tasks linked (TaskLink) to a CRM company, contact, deal or lead.
 * These are the record types a task may be linked to from a request (POST /tasks `links`, task list `linked_entity_*`).
 */
export const CRM_TASK_LINK_TYPES = ['CRM_COMPANY', 'CRM_CONTACT', 'CRM_DEAL', 'CRM_LEAD'] as const;
export type CrmTaskLinkType = (typeof CRM_TASK_LINK_TYPES)[number];

const READ_KEY: Record<CrmTaskLinkType, string> = {
    CRM_COMPANY: 'crm.companies.read',
    CRM_CONTACT: 'crm.contacts.read',
    CRM_DEAL: 'crm.deals.read',
    CRM_LEAD: 'crm.leads.read',
};

export const isCrmTaskLinkType = (t: string): t is CrmTaskLinkType => (CRM_TASK_LINK_TYPES as readonly string[]).includes(t);

/**
 * Names of the CRM records the caller can read (record read key + CRM scope), by id. Records outside the caller's
 * scope are left out, so their names never leak through a task.
 */
export async function crmLinkLabels(prisma: PrismaService, ctx: OrgContext, links: { entity_type: string; entity_id: string }[]): Promise<Map<string, string>> {
    const ids = (type: CrmTaskLinkType) => (ctx.can(READ_KEY[type]) ? [...new Set(links.filter((l) => l.entity_type === type).map((l) => l.entity_id))] : []);
    const org = ctx.organization_id;
    const [companies, contacts, deals, leads] = await Promise.all([
        ids('CRM_COMPANY').length ? prisma.crmCompany.findMany({ where: { id: { in: ids('CRM_COMPANY') }, organization_id: org, ...companyScopeWhere(ctx, READ_KEY.CRM_COMPANY) }, select: { id: true, name: true } }) : [],
        ids('CRM_CONTACT').length ? prisma.crmContact.findMany({ where: { id: { in: ids('CRM_CONTACT') }, organization_id: org, ...contactScopeWhere(ctx, READ_KEY.CRM_CONTACT) }, select: { id: true, first_name: true, last_name: true } }) : [],
        ids('CRM_DEAL').length ? prisma.crmDeal.findMany({ where: { id: { in: ids('CRM_DEAL') }, organization_id: org, ...dealScopeWhere(ctx, READ_KEY.CRM_DEAL) }, select: { id: true, name: true } }) : [],
        ids('CRM_LEAD').length ? prisma.crmLead.findMany({ where: { id: { in: ids('CRM_LEAD') }, organization_id: org, ...leadScopeWhere(ctx, READ_KEY.CRM_LEAD) }, select: { id: true, name: true } }) : [],
    ]);
    const out = new Map<string, string>();
    for (const r of companies) out.set(r.id, r.name);
    for (const r of contacts) out.set(r.id, [r.first_name, r.last_name].filter(Boolean).join(' '));
    for (const r of deals) out.set(r.id, r.name);
    for (const r of leads) out.set(r.id, r.name);
    return out;
}

/** Checks the caller holds the read key of each linked CRM record and that the record is in their scope. */
export async function assertCrmLinksReadable(prisma: PrismaService, ctx: OrgContext, links: { entity_type: CrmTaskLinkType; entity_id: string }[]) {
    for (const l of links) {
        const key = READ_KEY[l.entity_type];
        if (!ctx.can(key)) throw new ForbiddenException({ message: `Linking a task to this record needs ${key}`, code: 'permission_denied', permission: key });
    }
    const labels = await crmLinkLabels(prisma, ctx, links);
    const missing = links.find((l) => !labels.has(l.entity_id));
    if (missing) throw new NotFoundException({ message: 'Linked CRM record not found', code: 'task_link_record_not_found', entity_type: missing.entity_type, entity_id: missing.entity_id });
}
