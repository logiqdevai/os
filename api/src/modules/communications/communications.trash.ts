import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { branchScopeWhere } from './common/comm.utils';

/**
 * Campaigns, templates, segments and recipient lists in the Campaigns trash (shared/trash). Deleting one moves it to
 * the trash; the daily clean-up (or "Delete forever") removes the row, and FK cascades take its children (audiences,
 * versions, members). The business guards (not live, nothing sent, not used by a live campaign) stay in each
 * service's remove() before moveToTrash.
 */
@Injectable()
export class CommunicationsTrash implements OnModuleInit {
    constructor(private readonly registry: TrashRegistry) { }

    onModuleInit() {
        const M = ModuleKey.COMMUNICATION;
        this.registry.registerMany([
            {
                type: 'campaign', module: M, entity_type: RecordEntityType.CAMPAIGN, event_prefix: 'communications.campaign', label: 'Campaign', plural: 'Campaigns',
                permissions: ['communications.campaigns.delete'],
                delegate: (db) => db.campaign,
                select: { name: true, channel: true, status: true },
                display: (r) => ({ title: r.name, subtitle: [r.channel, r.status].filter(Boolean).map((v) => String(v).toLowerCase()).join(' · ') || null }),
                search: ['name', 'subject'],
                scope: (ctx) => branchScopeWhere(ctx, 'communications.campaigns.delete', ['owner_membership_id', 'created_by_membership_id']) as Prisma.CampaignWhereInput,
                route: (id) => `/campaigns/${id}`,
                purge: async (_ctx, row, db) => { await db.campaign.delete({ where: { id: row.id } }); },
            },
            {
                type: 'comm_template', module: M, entity_type: RecordEntityType.COMM_TEMPLATE, event_prefix: 'communications.template', label: 'Template', plural: 'Templates',
                permissions: ['communications.templates.delete'],
                delegate: (db) => db.commTemplate,
                select: { name: true, channel: true, category: true },
                display: (r) => ({ title: r.name, subtitle: [r.channel, r.category].filter(Boolean).map((v) => String(v).toLowerCase()).join(' · ') || null }),
                search: ['name', 'slug', 'description'],
                scope: (ctx) => branchScopeWhere(ctx, 'communications.templates.delete', ['created_by_membership_id']) as Prisma.CommTemplateWhereInput,
                route: (id) => `/campaigns/templates/${id}`,
                purge: async (_ctx, row, db) => { await db.commTemplate.delete({ where: { id: row.id } }); },
            },
            {
                type: 'segment', module: M, event_prefix: 'communications.segment', label: 'Segment', plural: 'Segments',
                permissions: ['communications.segments.delete'],
                delegate: (db) => db.segment,
                select: { name: true, last_count: true },
                display: (r) => ({ title: r.name, subtitle: r.last_count != null ? `${r.last_count} recipients when last counted` : null }),
                search: ['name', 'description'],
                route: (id) => `/campaigns/segments/${id}`,
                purge: async (_ctx, row, db) => { await db.segment.delete({ where: { id: row.id } }); },
            },
            {
                type: 'comm_recipient_list', module: M, event_prefix: 'communications.recipient_list', label: 'Recipient list', plural: 'Recipient lists',
                permissions: ['communications.recipient_lists.delete'],
                delegate: (db) => db.commRecipientList,
                select: { name: true, member_count: true },
                display: (r) => ({ title: r.name, subtitle: r.member_count != null ? `${r.member_count} members` : null }),
                search: ['name', 'description'],
                route: (id) => `/campaigns/lists/${id}`,
                purge: async (_ctx, row, db) => { await db.commRecipientList.delete({ where: { id: row.id } }); },
            },
        ]);
    }
}
