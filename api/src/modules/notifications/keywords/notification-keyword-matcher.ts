import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChannelKind, ChannelNotificationLevel, ModuleKey, NotificationCategory, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { EventsService } from '@/shared/events/events.service';
import { NotificationsService } from '../notifications.service';
import { NotifyRecipient } from '../interfaces/notify.interface';
import { displayName } from '@/shared/utils/people/display-name.utils';
import { PublishedEvent } from '@/shared/events/interfaces/events.interface';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';

/** Event key of a keyword notification (registered in the event catalog by NotificationPreferencesService). */
export const KEYWORD_EVENT_KEY = 'messaging.keyword_matched';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A keyword as a regular expression: whole words use Unicode letter / digit boundaries, so "plan" never matches "planning". */
export function keywordPattern(k: { keyword: string; match_whole_word: boolean; case_sensitive: boolean }) {
    const body = escape(k.keyword).replace(/ /g, '\\s+');
    const source = k.match_whole_word ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body;
    return new RegExp(source, k.case_sensitive ? 'u' : 'iu');
}

/** Up to ~160 characters of the message around the first match. */
function snippet(text: string, index: number, length: number) {
    const start = Math.max(0, index - 60);
    const end = Math.min(text.length, index + length + 100);
    return `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '…' : ''}`;
}

/**
 * 14 §6, 12 §32 — keyword subscriptions. Listens for `messaging.message.posted` and notifies every member whose
 * keyword appears in the new message, when they belong to the conversation (an authorized conversation).
 *
 * Never matched: encrypted messages (the server cannot read them, 12 §56), 1:1 direct messages (the recipient is
 * already notified), the author, people the message already mentions, and members who muted the channel or turned
 * keyword alerts off for it (ChannelNotificationSetting.notify_keywords / level NOTHING). One notification per person
 * per message, even when several of their keywords match. Delivery follows the event type `messaging.keyword_matched`
 * and the member's own preferences, quiet hours and channels like every other notification.
 */
@Injectable()
export class NotificationKeywordMatcher implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(NotificationKeywordMatcher.name);
    private readonly listener = (event: PublishedEvent) => {
        if (event.event_key !== 'messaging.message.posted' || event.module !== ModuleKey.MESSAGING) return;
        this.handle(event).catch((error) => this.logger.warn(`keyword matching failed for ${event.entity_id}: ${(error as Error).message}`));
    };

    constructor(
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
        private readonly prisma: PrismaService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    async handle(event: PublishedEvent) {
        const p = (event.payload ?? {}) as Record<string, unknown>;
        if (p.encrypted || !event.entity_id) return;
        const now = new Date();
        const keywords = await this.prisma.notificationKeyword.findMany({
            where: { organization_id: event.organization_id, is_enabled: true, OR: [{ disabled_until: null }, { disabled_until: { lte: now } }] },
            select: { membership_id: true, keyword: true, match_whole_word: true, case_sensitive: true },
        });
        if (!keywords.length) return;

        const message = await this.prisma.message.findFirst({
            where: { id: event.entity_id, organization_id: event.organization_id, deleted_at: null, is_encrypted: false },
            select: {
                id: true, channel_id: true, parent_message_id: true, body_plain: true, author_membership_id: true, expires_at: true,
                channel: { select: { kind: true, name: true } },
                mentions: { select: { membership_id: true } },
            },
        });
        if (!message?.body_plain?.trim() || message.channel.kind === ChannelKind.DIRECT) return;

        const mentioned = new Set([...message.mentions.map((m) => m.membership_id), ...(Array.isArray(p.mentioned_membership_ids) ? (p.mentioned_membership_ids as string[]) : [])]);
        const candidates = keywords.filter((k) => k.membership_id !== message.author_membership_id && !mentioned.has(k.membership_id));
        if (!candidates.length) return;

        // Authorized conversation: an active member of the channel who has not muted it or turned keyword alerts off there.
        const members = await this.prisma.channelMember.findMany({
            where: { channel_id: message.channel_id, membership_id: { in: [...new Set(candidates.map((k) => k.membership_id))] }, left_at: null, removed_at: null },
            select: { membership_id: true, muted_until: true, notification_settings: { select: { level: true, notify_keywords: true } } },
        });
        const allowed = new Set(
            members
                .filter((m) => !(m.muted_until && m.muted_until > now))
                .filter((m) => m.notification_settings?.notify_keywords !== false && m.notification_settings?.level !== ChannelNotificationLevel.NOTHING)
                .map((m) => m.membership_id as string),
        );

        const text = message.body_plain;
        const matches = new Map<string, { keyword: string; index: number; length: number }>();
        for (const k of candidates) {
            if (!allowed.has(k.membership_id) || matches.has(k.membership_id)) continue;
            const m = keywordPattern(k).exec(text);
            if (m) matches.set(k.membership_id, { keyword: k.keyword, index: m.index, length: m[0].length });
        }
        if (!matches.size) return;

        const actor = message.author_membership_id
            ? await this.prisma.membership.findUnique({ where: { id: message.author_membership_id }, select: { user: { select: USER_SUMMARY_SELECT } } })
            : null;
        const who = actor ? displayName(actor.user) : 'Someone';
        const where = message.channel.kind === ChannelKind.GROUP_DIRECT || !message.channel.name ? 'a conversation' : `#${message.channel.name}`;
        const first = [...matches.values()][0];
        const recipients: NotifyRecipient[] = [...matches.entries()].map(([membership_id, m]) => ({
            membership_id,
            category: NotificationCategory.MENTION,
            audience_reason: 'keyword',
            title: `${who} mentioned "${m.keyword}" in ${where}`,
        }));
        // A self-destructing message never shows its text outside the conversation (12 §11).
        const body = message.expires_at ? '⏱ Self-destructing message' : snippet(text, first.index, first.length);

        await this.notifications.deliver(
            { organization_id: event.organization_id, membership_id: message.author_membership_id, user_id: null },
            {
                recipient_membership_ids: [],
                event_key: KEYWORD_EVENT_KEY,
                module: ModuleKey.MESSAGING,
                category: NotificationCategory.MENTION,
                title: `${who} mentioned one of your keywords in ${where}`,
                body,
                link: message.parent_message_id ? `/messages/c/${message.channel_id}?thread=${message.parent_message_id}` : `/messages/c/${message.channel_id}?message=${message.id}`,
                entity_type: RecordEntityType.MESSAGE,
                entity_id: message.id,
                entity_label: where,
                idempotency_key: `keyword:${message.id}`,
                platform_event_id: event.id,
                // Each member's keyword is only in their own title: members never see each other's keywords.
                data: { channel_id: message.channel_id, message_id: message.id },
            },
            recipients,
        );
    }
}
