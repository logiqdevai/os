import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { systemContext } from '@/shared/authorization/utils/system-context.utils';
import { readAiConfig } from '../common/channel-config.utils';
import { ConversationsService } from './conversations.service';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';

/**
 * Inbox automatic reply (13 §7, SupportInbox.auto_reply_body). When a customer opens a conversation (email, widget, portal, form,
 * API) in an inbox with an automatic reply, that text goes back once, delivered like an agent reply (an email on EMAIL
 * conversations, in-app on chat and portal). It is not a response: SLA first response, metrics and the AI agent ignore it. Skipped
 * when the channel's AI agent answers on its own (`AUTO_REPLY`), when someone already replied, and for logged phone calls.
 */
@Injectable()
export class SupportAutoReplyService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(SupportAutoReplyService.name);
    private readonly listener = (e: PublishedEvent) => this.onEvent(e);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly conversations: ConversationsService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    private onEvent(e: PublishedEvent) {
        if (!e.entity_id) return;
        const p = (e.payload ?? {}) as Record<string, unknown>;
        const run = (fn: () => Promise<unknown>) => setImmediate(() => fn().catch((err) => this.logger.warn(`auto reply for ${e.entity_id} failed: ${(err as Error).message}`)));
        if (e.event_key === 'support.conversation.created' && e.entity_type === 'SUPPORT_CONVERSATION') {
            const id = e.entity_id;
            run(() => this.reply(e.organization_id, id));
        } else if (e.event_key === 'support.ticket.created' && p.source === 'PORTAL') {
            // Portal requests open their PORTAL conversation inside the ticket transaction (no conversation event).
            const ticketId = e.entity_id;
            run(async () => {
                const t = await this.prisma.ticket.findFirst({ where: { id: ticketId, organization_id: e.organization_id }, select: { conversation_id: true } });
                if (t?.conversation_id) await this.reply(e.organization_id, t.conversation_id);
            });
        }
    }

    /** Send the inbox's automatic reply on a conversation, once. Returns the message id, or null when nothing was sent. */
    async reply(organizationId: string, conversationId: string): Promise<string | null> {
        const conv = await this.prisma.supportConversation.findFirst({
            where: { id: conversationId, organization_id: organizationId, merged_into_conversation_id: null },
            select: {
                id: true, channel_type: true, customer_email: true, customer_user_id: true,
                inbox: { select: { name: true, auto_reply_body: true } },
                channel: { select: { ai_agent_enabled: true, config: true } },
            },
        });
        const body = conv?.inbox?.auto_reply_body?.trim();
        if (!conv || !body) return null;
        if (conv.channel?.ai_agent_enabled && readAiConfig(conv.channel.config).mode === 'AUTO_REPLY') return null;
        // Only the first customer message gets it: the thread must be exactly one customer message, not a logged call.
        const thread = await this.prisma.supportMessage.findMany({
            where: { conversation_id: conversationId, deleted_at: null, kind: { in: ['CUSTOMER', 'AGENT', 'AI_AGENT'] } },
            select: { kind: true, call_direction: true },
            take: 2,
        });
        if (thread.length !== 1 || thread[0].kind !== 'CUSTOMER' || thread[0].call_direction) return null;

        const message = await this.prisma.$transaction((tx) =>
            this.conversations.addMessage(tx, conversationId, { kind: 'AGENT', body, author_name: conv.inbox?.name ?? null, counts_as_response: false, auto_reply: true, channel_type: conv.channel_type }),
        );
        const ctx = systemContext(organizationId);
        await this.audit.record(ctx, 'support_message.auto_reply_sent', { resource_type: 'support_conversation', resource_id: conversationId, metadata: { message_id: message.id } });
        this.events.publish(ctx, {
            event_key: 'support.conversation.replied',
            module: ModuleKey.SUPPORT,
            entity_type: 'SUPPORT_CONVERSATION',
            entity_id: conversationId,
            payload: { message_id: message.id, kind: 'AGENT', auto_reply: true, channel_type: conv.channel_type, customer_email: conv.customer_email, customer_user_id: conv.customer_user_id },
        });
        return message.id;
    }
}
