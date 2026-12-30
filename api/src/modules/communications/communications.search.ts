import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { branchScopeWhere } from './common/comm.utils';

/** Campaigns in the global search (shared/search): name, subject and description, in the caller's campaign scope. */
@Injectable()
export class CommunicationsSearch implements OnModuleInit {
    constructor(private readonly registry: SearchRegistry) { }

    onModuleInit() {
        this.registry.register({
            type: 'campaign', module: ModuleKey.COMMUNICATION, label: 'Campaign', plural: 'Campaigns', permissions: ['communications.campaigns.read'],
            delegate: (db) => db.campaign,
            where: { deleted_at: null, is_template: false },
            fields: ['name', 'subject', 'description'],
            select: { name: true, subject: true, description: true, status: true, channel: true },
            display: (r) => ({ title: r.name, subtitle: [r.subject, r.status ? String(r.status).charAt(0) + String(r.status).slice(1).toLowerCase().replace(/_/g, ' ') : null].filter(Boolean).join(' · ') || null }),
            snippet_fields: ['description'],
            scope: (ctx) => branchScopeWhere(ctx, 'communications.campaigns.read', ['owner_membership_id', 'created_by_membership_id']) as Prisma.CampaignWhereInput as Record<string, unknown>,
            route: (r) => `/campaigns/${r.id}`,
        });
    }
}
