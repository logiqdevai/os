import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { companyScopeWhere, contactScopeWhere, dealScopeWhere, leadScopeWhere } from './common/crm-scope.utils';

const personName = (r: { first_name?: string | null; last_name?: string | null }) => [r.first_name, r.last_name].filter(Boolean).join(' ');

/**
 * CRM records in the CRM trash (shared/trash). Deleting a company, contact, lead or deal moves it to the trash; the
 * daily clean-up (or "Delete forever") removes it with its notes, tags, custom field values and links.
 */
@Injectable()
export class CrmTrash implements OnModuleInit {
    constructor(private readonly registry: TrashRegistry) { }

    onModuleInit() {
        const M = ModuleKey.CRM;
        this.registry.registerMany([
            {
                type: 'crm_company', module: M, entity_type: RecordEntityType.CRM_COMPANY, event_prefix: 'crm.company', label: 'Company', plural: 'Companies',
                permissions: ['crm.companies.delete'],
                delegate: (db) => db.crmCompany,
                select: { name: true, website: true },
                display: (r) => ({ title: r.name, subtitle: r.website }),
                search: ['name', 'website'],
                scope: (ctx) => companyScopeWhere(ctx, 'crm.companies.delete'),
                route: (id) => `/crm/companies/${id}`,
                purge: async (_ctx, row, db) => { await db.crmCompany.delete({ where: { id: row.id } }); },
            },
            {
                type: 'crm_contact', module: M, entity_type: RecordEntityType.CRM_CONTACT, event_prefix: 'crm.contact', label: 'Contact', plural: 'Contacts',
                permissions: ['crm.contacts.delete'],
                delegate: (db) => db.crmContact,
                select: { first_name: true, last_name: true, email: true },
                display: (r) => ({ title: personName(r as { first_name?: string; last_name?: string }) || r.email, subtitle: r.email }),
                search: ['first_name', 'last_name', 'email'],
                scope: (ctx) => contactScopeWhere(ctx, 'crm.contacts.delete'),
                route: (id) => `/crm/contacts/${id}`,
                purge: async (_ctx, row, db) => { await db.crmContact.delete({ where: { id: row.id } }); },
            },
            {
                type: 'crm_lead', module: M, entity_type: RecordEntityType.CRM_LEAD, event_prefix: 'crm.lead', label: 'Lead', plural: 'Leads',
                permissions: ['crm.leads.delete'],
                delegate: (db) => db.crmLead,
                select: { name: true, email: true, company_name: true },
                display: (r) => ({ title: r.name, subtitle: [r.company_name, r.email].filter(Boolean).join(' · ') || null }),
                search: ['name', 'email', 'company_name'],
                scope: (ctx) => leadScopeWhere(ctx, 'crm.leads.delete'),
                route: (id) => `/crm/leads/${id}`,
                purge: async (_ctx, row, db) => { await db.crmLead.delete({ where: { id: row.id } }); },
            },
            {
                type: 'crm_deal', module: M, entity_type: RecordEntityType.CRM_DEAL, event_prefix: 'crm.deal', label: 'Deal', plural: 'Deals',
                permissions: ['crm.deals.delete'],
                delegate: (db) => db.crmDeal,
                select: { name: true, status: true },
                display: (r) => ({ title: r.name, subtitle: r.status ? String(r.status).toLowerCase() : null }),
                search: ['name'],
                scope: (ctx) => dealScopeWhere(ctx, 'crm.deals.delete'),
                route: (id) => `/crm/deals/${id}`,
                purge: async (_ctx, row, db) => { await db.crmDeal.delete({ where: { id: row.id } }); },
            },
        ]);
    }
}
