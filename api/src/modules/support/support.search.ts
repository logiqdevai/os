import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { SUPPORT_PERMS } from './common/support.constants';
import { conversationScopeWhere, ticketScopeWhere } from './common/support-scope.utils';
import { containsText } from '@/shared/search/utils/contains-text.utils';

const humanize = (v: unknown) => (v ? String(v).charAt(0) + String(v).slice(1).toLowerCase().replace(/_/g, ' ') : null);
/** Messages a conversation is found by (system lines are not content). */
const TEXT_KINDS = ['CUSTOMER', 'AGENT', 'AI_AGENT', 'INTERNAL_NOTE'];

/**
 * Support in the global search (shared/search): tickets (reference, subject, description), conversations (subject,
 * customer, and the text of their messages) and knowledge articles. Tickets and conversations use the support scope.
 */
@Injectable()
export class SupportSearch implements OnModuleInit {
    constructor(private readonly registry: SearchRegistry) { }

    onModuleInit() {
        const M = ModuleKey.SUPPORT;
        this.registry.registerMany([
            {
                type: 'ticket', module: M, label: 'Ticket', plural: 'Tickets', permissions: [SUPPORT_PERMS.ticketsRead], weight: 2,
                delegate: (db) => db.ticket,
                where: { deleted_at: null, merged_into_ticket_id: null },
                fields: ['reference', 'subject', 'description', 'requester_name', 'requester_email'],
                is_exact: (r, q) => String(r.reference).toLowerCase() === q.toLowerCase(),
                select: { reference: true, subject: true, description: true, priority: true, status: { select: { name: true } }, company: { select: { name: true } } },
                display: (r) => ({ title: r.subject, subtitle: [r.reference, r.status?.name, r.company?.name].filter(Boolean).join(' · ') }),
                snippet_fields: ['description'],
                scope: (ctx) => ticketScopeWhere(ctx, SUPPORT_PERMS.ticketsRead) as Record<string, unknown>,
                route: (r) => `/support/tickets/${r.reference}`,
            },
            {
                type: 'support_conversation', module: M, label: 'Conversation', plural: 'Conversations', permissions: [SUPPORT_PERMS.conversationsRead], weight: 1,
                delegate: (db) => db.supportConversation,
                where: { merged_into_conversation_id: null },
                fields: ['subject', 'customer_name', 'customer_email'],
                match: (q) => [{ messages: { some: { deleted_at: null, kind: { in: TEXT_KINDS }, body: containsText(q) } } }],
                select: (q) => ({
                    subject: true, customer_name: true, customer_email: true, status: true, channel_type: true,
                    messages: { where: { deleted_at: null, kind: { in: TEXT_KINDS }, body: containsText(q) }, orderBy: { created_at: 'desc' }, take: 1, select: { body: true } },
                }),
                display: (r) => ({ title: r.subject || r.customer_name || r.customer_email || 'Conversation', subtitle: [r.customer_name ?? r.customer_email, humanize(r.channel_type), humanize(r.status)].filter(Boolean).join(' · ') || null }),
                snippet: (r) => r.messages?.[0]?.body,
                scope: (ctx) => conversationScopeWhere(ctx, SUPPORT_PERMS.conversationsRead) as Record<string, unknown>,
                order_by: { last_message_at: { sort: 'desc', nulls: 'last' } },
                route: (r) => `/support/c/${r.id}`,
            },
            {
                type: 'knowledge_article', module: M, label: 'Article', plural: 'Knowledge articles', permissions: [SUPPORT_PERMS.knowledgeRead],
                delegate: (db) => db.knowledgeArticle,
                where: { deleted_at: null },
                fields: ['title', 'summary', 'body'],
                select: { title: true, summary: true, body: true, status: true },
                display: (r) => ({ title: r.title, subtitle: ['Knowledge base', humanize(r.status)].filter(Boolean).join(' · ') }),
                snippet_fields: ['summary', 'body'],
                route: (r) => `/support/knowledge/${r.id}`,
            },
        ]);
    }
}
