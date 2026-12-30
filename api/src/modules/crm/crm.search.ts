import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { companyScopeWhere, contactScopeWhere, dealScopeWhere, leadScopeWhere } from './common/crm-scope.utils';

const personName = (r: { first_name?: string | null; last_name?: string | null }) => [r.first_name, r.last_name].filter(Boolean).join(' ');
const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });
const LIVE = { deleted_at: null, merged_into_id: null };

/** CRM in the global search (shared/search): companies, contacts, leads and deals, each in the caller's CRM scope. */
@Injectable()
export class CrmSearch implements OnModuleInit {
    constructor(private readonly registry: SearchRegistry) { }

    onModuleInit() {
        const M = ModuleKey.CRM;
        this.registry.registerMany([
            {
                type: 'crm_company', module: M, label: 'Company', plural: 'Companies', permissions: ['crm.companies.read'], weight: 2,
                delegate: (db) => db.crmCompany, where: LIVE,
                fields: ['name', 'legal_name', 'website', 'email', 'vat_number', 'description'],
                select: { name: true, website: true, industry: true, description: true },
                display: (r) => ({ title: r.name, subtitle: [r.industry, r.website].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['description'],
                scope: (ctx) => companyScopeWhere(ctx, 'crm.companies.read') as Record<string, unknown>,
                route: (r) => `/crm/companies/${r.id}`,
            },
            {
                type: 'crm_contact', module: M, label: 'Contact', plural: 'Contacts', permissions: ['crm.contacts.read'], weight: 2,
                delegate: (db) => db.crmContact, where: LIVE,
                fields: ['first_name', 'last_name', 'email', 'phone', 'job_title', 'description'],
                // "Jane Doe": first and last name together.
                match: (q) => {
                    const [first, ...rest] = q.trim().split(/\s+/);
                    return rest.length ? [{ first_name: contains(first), last_name: contains(rest.join(' ')) }] : [];
                },
                select: { first_name: true, last_name: true, email: true, job_title: true, description: true, company: { select: { name: true } } },
                display: (r) => ({ title: personName({ first_name: r.first_name, last_name: r.last_name }) || r.email || 'Contact', subtitle: [r.job_title, r.company?.name, r.email].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['description'],
                scope: (ctx) => contactScopeWhere(ctx, 'crm.contacts.read') as Record<string, unknown>,
                route: (r) => `/crm/contacts/${r.id}`,
            },
            {
                type: 'crm_lead', module: M, label: 'Lead', plural: 'Leads', permissions: ['crm.leads.read'], weight: 1,
                delegate: (db) => db.crmLead, where: LIVE,
                fields: ['name', 'company_name', 'contact_name', 'email', 'description'],
                select: { name: true, company_name: true, email: true, description: true },
                display: (r) => ({ title: r.name, subtitle: [r.company_name, r.email].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['description'],
                scope: (ctx) => leadScopeWhere(ctx, 'crm.leads.read') as Record<string, unknown>,
                route: (r) => `/crm/leads/${r.id}`,
            },
            {
                type: 'crm_deal', module: M, label: 'Deal', plural: 'Deals', permissions: ['crm.deals.read'], weight: 1,
                delegate: (db) => db.crmDeal, where: LIVE,
                fields: ['name', 'description', 'next_step'],
                select: { name: true, status: true, description: true, company: { select: { name: true } }, stage: { select: { name: true } } },
                display: (r) => ({ title: r.name, subtitle: [r.company?.name, r.stage?.name].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['description'],
                scope: (ctx) => dealScopeWhere(ctx, 'crm.deals.read') as Record<string, unknown>,
                route: (r) => `/crm/deals/${r.id}`,
            },
        ]);
    }
}
