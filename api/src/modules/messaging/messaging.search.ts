import { Injectable, OnModuleInit } from '@nestjs/common';
import { MessageKind, ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { MessagingAccessService } from './services/messaging-access.service';
import { UNSENT_STATUSES } from './utils/message-status.utils';
import { isoDate } from '@/shared/utils/dates/date.utils';

const DM_KINDS = ['DIRECT', 'GROUP_DIRECT'];
const person = (u: { display_name?: string | null; first_name?: string | null; last_name?: string | null } | null | undefined) =>
    (u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ')).trim() || null;
const where = (c: { kind: string; name: string | null; display_name: string | null }) => (DM_KINDS.includes(c.kind) ? 'Direct message' : `#${c.display_name ?? c.name ?? 'channel'}`);

/**
 * Messages in the global search (shared/search): message text (the same rows as the Messages search, 12 §30) and channels
 * by name, topic or description. Only conversations the caller can read; end-to-end encrypted messages are never
 * searched on the server (12 §56).
 */
@Injectable()
export class MessagingSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly access: MessagingAccessService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.MESSAGING;
        this.registry.registerMany([
            {
                type: 'message', module: M, label: 'Message', plural: 'Messages', permissions: ['messaging.messages.read'],
                delegate: (db) => db.message,
                where: { deleted_at: null, is_encrypted: false, kind: { not: MessageKind.SYSTEM }, status: { notIn: UNSENT_STATUSES } },
                fields: ['body_plain'],
                select: {
                    body_plain: true, channel_id: true, parent_message_id: true, created_at: true, integration_source: true,
                    author: { select: { user: { select: { display_name: true, first_name: true, last_name: true } } } },
                    channel: { select: { kind: true, name: true, display_name: true } },
                },
                display: (r) => ({ title: person(r.author?.user) ?? r.integration_source ?? 'Message', subtitle: `${where(r.channel)} · ${isoDate(new Date(r.created_at))}` }),
                snippet_fields: ['body_plain'],
                scope: (ctx) => ({ channel: this.access.readableWhere(ctx) }),
                order_by: { created_at: 'desc' },
                route: (r) => (r.parent_message_id ? `/messages/c/${r.channel_id}?thread=${r.parent_message_id}&message=${r.id}` : `/messages/c/${r.channel_id}?message=${r.id}`),
            },
            {
                type: 'channel', module: M, label: 'Channel', plural: 'Channels', permissions: ['messaging.channels.read'], weight: 1,
                delegate: (db) => db.channel,
                where: { deleted_at: null, kind: { notIn: DM_KINDS } },
                fields: ['name', 'display_name', 'slug', 'topic', 'description', 'purpose'],
                select: { name: true, display_name: true, kind: true, topic: true, description: true, member_count: true, archived_at: true },
                display: (r) => ({ title: where({ kind: r.kind, name: r.name, display_name: r.display_name }), subtitle: [r.topic, `${r.member_count} member${r.member_count === 1 ? '' : 's'}`, r.archived_at ? 'Archived' : null].filter(Boolean).join(' · ') }),
                snippet_fields: ['description'],
                scope: (ctx) => this.access.readableWhere(ctx) as Record<string, unknown>,
                route: (r) => `/messages/c/${r.id}`,
            },
        ]);
    }
}
