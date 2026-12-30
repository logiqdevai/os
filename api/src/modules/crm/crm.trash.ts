import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { CRM_PRIVATE_NOTES } from './common/crm.constants';
import { activityScopeWhere, companyScopeWhere, contactScopeWhere, dealScopeWhere, leadScopeWhere } from './common/crm-scope.utils';

const personName = (r: { first_name?: string | null; last_name?: string | null }) => [r.first_name, r.last_name].filter(Boolean).join(' ');

type CrmParent = 'CRM_COMPANY' | 'CRM_CONTACT' | 'CRM_LEAD' | 'CRM_DEAL';
const PARENTS: { type: CrmParent; resource: string; label: string }[] = [
    { type: 'CRM_COMPANY', resource: 'companies', label: 'company' },
    { type: 'CRM_CONTACT', resource: 'contacts', label: 'contact' },
    { type: 'CRM_LEAD', resource: 'leads', label: 'lead' },
    { type: 'CRM_DEAL', resource: 'deals', label: 'deal' },
];

/**
 * CRM records in the CRM trash (shared/trash). Deleting a company, contact, lead or deal moves it to the trash; the
 * daily clean-up (or "Delete forever") removes it with its notes, tags, custom field values and links. Activities and
 * notes deleted on their own go to the same trash and come back only while their record is not in the trash.
 */
@Injectable()
export class CrmTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
    ) { }

    /** The parent record (company, contact, lead, deal), trashed or not; null when it is gone. */
    private parent(type: CrmParent, id: string, org: string) {
        const where = { id, organization_id: org, deleted_at: undefined };
        const select = { id: true, deleted_at: true };
        switch (type) {
            case 'CRM_COMPANY': return this.prisma.crmCompany.findFirst({ where, select });
            case 'CRM_CONTACT': return this.prisma.crmContact.findFirst({ where, select });
            case 'CRM_LEAD': return this.prisma.crmLead.findFirst({ where, select });
            case 'CRM_DEAL': return this.prisma.crmDeal.findFirst({ where, select });
        }
    }

    /** 409 while a record the item belongs to is in the trash. */
    private async assertParentsLive(ctx: OrgContext, parents: [CrmParent, string | null | undefined][]) {
        for (const [type, id] of parents) {
            if (!id) continue;
            const row = await this.parent(type, id, ctx.organization_id);
            const label = PARENTS.find((p) => p.type === type)!.label;
            if (row?.deleted_at) throw new ConflictException({ message: `Restore the ${label} first`, code: 'parent_in_trash' });
        }
    }

    /**
     * Notes the caller could delete (same rule as `CrmNotesService.remove`): the parent record within the scope of its
     * update key, written by the caller or with the parent's delete key, and private notes only for their author or
     * holders of crm.notes.private.read.
     */
    private async noteScope(ctx: OrgContext) {
        const org = ctx.organization_id;
        const me = ctx.membership_id ?? '__none__';
        const branches: Record<string, unknown>[] = [];
        for (const p of PARENTS) {
            const key = `crm.${p.resource}.update`;
            if (!ctx.can(key)) continue;
            const scope = p.type === 'CRM_COMPANY' ? companyScopeWhere(ctx, key) : p.type === 'CRM_CONTACT' ? contactScopeWhere(ctx, key) : p.type === 'CRM_LEAD' ? leadScopeWhere(ctx, key) : dealScopeWhere(ctx, key);
            let parent: Record<string, unknown> = {};
            if (Object.keys(scope).length) {
                const where = { organization_id: org, deleted_at: undefined, ...scope } as never;
                const select = { id: true } as const;
                const rows: { id: string }[] =
                    p.type === 'CRM_COMPANY' ? await this.prisma.crmCompany.findMany({ where, select })
                        : p.type === 'CRM_CONTACT' ? await this.prisma.crmContact.findMany({ where, select })
                            : p.type === 'CRM_LEAD' ? await this.prisma.crmLead.findMany({ where, select })
                                : await this.prisma.crmDeal.findMany({ where, select });
                parent = { entity_id: { in: rows.map((r) => r.id) } };
            }
            branches.push({ entity_type: p.type, ...parent, ...(ctx.can(`crm.${p.resource}.delete`) ? {} : { author_membership_id: me }) });
        }
        if (!branches.length) return null;
        const privacy = ctx.can(CRM_PRIVATE_NOTES) ? {} : { OR: [{ is_private: false }, { author_membership_id: me }] };
        return { AND: [{ OR: branches }, privacy] };
    }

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
            {
                type: 'crm_activity', module: M, entity_type: RecordEntityType.CRM_ACTIVITY, event_prefix: 'crm.activity', label: 'Activity', plural: 'Activities',
                permissions: ['crm.activities.delete'],
                delegate: (db) => db.crmActivity,
                select: { title: true, type: true, company_id: true, contact_id: true, lead_id: true, deal_id: true, company: { select: { name: true } }, deal: { select: { name: true } }, lead: { select: { name: true } } },
                display: (r) => ({
                    title: r.title,
                    subtitle: [String(r.type).toLowerCase().replace('_', ' '), r.deal?.name ?? r.lead?.name ?? r.company?.name].filter(Boolean).join(' · '),
                }),
                search: ['title', 'description'],
                scope: (ctx) => activityScopeWhere(ctx, 'crm.activities.delete') as Record<string, unknown>,
                assertRestorable: (ctx, row) => this.assertParentsLive(ctx, [['CRM_DEAL', row.deal_id], ['CRM_LEAD', row.lead_id], ['CRM_CONTACT', row.contact_id], ['CRM_COMPANY', row.company_id]]),
                route: () => '/crm/activities',
                purge: async (_ctx, row, db) => { await db.crmActivity.delete({ where: { id: row.id } }); },
            },
            {
                type: 'crm_note', module: M, event_prefix: 'crm.note', label: 'Note', plural: 'Notes',
                permissions: PARENTS.map((p) => `crm.${p.resource}.update`),
                delegate: (db) => db.crmNote,
                select: { body: true, entity_type: true, entity_id: true, is_private: true, author_membership_id: true },
                display: (r) => {
                    const text = String(r.body ?? '').replace(/[#*_`>\[\]]/g, '').replace(/\s+/g, ' ').trim();
                    const on = PARENTS.find((p) => p.type === r.entity_type)?.label;
                    return { title: text.length > 80 ? `${text.slice(0, 80)}…` : text, subtitle: [on && `Note on a ${on}`, r.is_private ? 'private' : null].filter(Boolean).join(' · ') || null };
                },
                search: ['body'],
                scope: (ctx) => this.noteScope(ctx),
                assertRestorable: (ctx, row) => this.assertParentsLive(ctx, [[row.entity_type as CrmParent, row.entity_id]]),
                purge: async (_ctx, row, db) => { await db.crmNote.delete({ where: { id: row.id } }); },
            },
        ]);
    }
}
