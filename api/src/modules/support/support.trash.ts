import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService } from '@/shared/events/events.service';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { SUPPORT_PERMS } from './common/support.constants';
import { ticketScopeWhere } from './common/support-scope.utils';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';
import { TrashDb } from '@/shared/trash/interfaces/trash.interface';

/** An incident's ticket counter counts the tickets that are not in the trash. */
export async function refreshIncidentTicketCount(db: TrashDb, incidentId: string | null | undefined) {
    if (!incidentId) return;
    await db.supportIncident.update({ where: { id: incidentId }, data: { ticket_count: await db.ticket.count({ where: { incident_id: incidentId } }) } });
}

/**
 * Support records in the Support trash (shared/trash): tickets, help-center articles, saved replies and incidents. Deleting one
 * moves it to the trash (hidden everywhere, also from the public help center and the portal); the daily clean-up or
 * "Delete forever" removes it with its children (history, SLA timers, versions, feedback cascade).
 */
@Injectable()
export class SupportTrash implements OnModuleInit, OnModuleDestroy {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly prisma: PrismaService,
        private readonly events: EventsService,
    ) { }

    /** A restored ticket counts again on its incident. */
    private readonly listener = (e: PublishedEvent) => {
        if (e.event_key !== 'support.ticket.restored_from_trash' || !e.entity_id) return;
        this.prisma.ticket.findUnique({ where: { id: e.entity_id }, select: { incident_id: true } })
            .then((t) => refreshIncidentTicketCount(this.prisma, t?.incident_id))
            .catch(() => undefined);
    };

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
        const M = ModuleKey.SUPPORT;
        this.registry.registerMany([
            {
                type: 'ticket', module: M, entity_type: RecordEntityType.TICKET, event_prefix: 'support.ticket', label: 'Ticket', plural: 'Tickets',
                permissions: [SUPPORT_PERMS.ticketsDelete],
                delegate: (db) => db.ticket,
                select: { reference: true, subject: true, requester_name: true, incident_id: true },
                display: (r) => ({ title: `${r.reference} · ${r.subject}`, subtitle: r.requester_name }),
                search: ['reference', 'subject', 'requester_name', 'requester_email'],
                // Same rule as the delete endpoint: tickets the caller can see.
                scope: (ctx) => ticketScopeWhere(ctx, SUPPORT_PERMS.ticketsRead),
                route: (id) => `/support/tickets/${id}`,
                purge: async (_ctx, row, db) => {
                    await db.ticket.delete({ where: { id: row.id } });
                    await refreshIncidentTicketCount(db, row.incident_id);
                },
            },
            {
                type: 'knowledge_article', module: M, entity_type: RecordEntityType.KNOWLEDGE_ARTICLE, event_prefix: 'support.knowledge_article', label: 'Article', plural: 'Articles',
                permissions: [SUPPORT_PERMS.knowledgeDelete],
                delegate: (db) => db.knowledgeArticle,
                select: { title: true, slug: true, locale: true, status: true },
                display: (r) => ({ title: r.title, subtitle: [String(r.status).toLowerCase().replace('_', ' '), r.locale].filter(Boolean).join(' · ') }),
                search: ['title', 'slug', 'summary'],
                route: (id) => `/support/knowledge/${id}`,
                purge: async (_ctx, row, db) => { await db.knowledgeArticle.delete({ where: { id: row.id } }); },
            },
            {
                type: 'canned_response', module: M, event_prefix: 'support.canned_response', label: 'Saved reply', plural: 'Saved replies',
                permissions: [SUPPORT_PERMS.cannedManage, SUPPORT_PERMS.conversationsReply],
                delegate: (db) => db.supportCannedResponse,
                select: { name: true, shortcut: true, scope: true, owner_membership_id: true },
                display: (r) => ({ title: r.name, subtitle: [r.shortcut, String(r.scope).toLowerCase()].filter(Boolean).join(' · ') }),
                search: ['name', 'shortcut', 'body'],
                // Personal replies belong to their owner only (same rule as editing and deleting them); agents without the
                // manage key only have their own personal replies.
                scope: (ctx) => {
                    const own = { scope: 'PERSONAL' as const, owner_membership_id: ctx.membership_id ?? '__none__' };
                    return ctx.can(SUPPORT_PERMS.cannedManage) ? { OR: [{ scope: { not: 'PERSONAL' as const } }, own] } : own;
                },
                route: () => '/support/macros',
                purge: async (_ctx, row, db) => { await db.supportCannedResponse.delete({ where: { id: row.id } }); },
            },
            {
                // Its tickets keep their link while it is in the trash (a restore brings the grouping back); the purge
                // deletes the timeline (cascade) and unlinks the tickets (SetNull).
                type: 'support_incident', module: M, event_prefix: 'support.incident', label: 'Incident', plural: 'Incidents',
                permissions: [SUPPORT_PERMS.ticketsDelete],
                delegate: (db) => db.supportIncident,
                select: { title: true, status: true, severity: true },
                display: (r) => ({ title: r.title, subtitle: [String(r.severity).toLowerCase(), String(r.status).toLowerCase()].join(' · ') }),
                search: ['title', 'description'],
                route: (id) => `/support/incidents/${id}`,
                purge: async (_ctx, row, db) => { await db.supportIncident.delete({ where: { id: row.id } }); },
            },
        ]);
    }
}
