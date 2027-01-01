import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { MessageReminderStatus, ModuleKey, NotificationCategory } from 'generated/prisma';
import { DateTime } from 'luxon';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { MessagesService } from './messages.service';
import { MessagingAccessService } from './messaging-access.service';
import { CreateMessageReminderDto, ListMessageRemindersQuery, UpdateMessageReminderDto } from '../dto/message-reminder.dto';
import { backgroundContext } from '@/shared/authorization/utils/system-context.utils';

const OPEN: MessageReminderStatus[] = [MessageReminderStatus.PENDING, MessageReminderStatus.SNOOZED, MessageReminderStatus.TRIGGERED];

/**
 * 12 — "Remind me about this message": private to the member, notified at remind_at (14), shown on their calendar as a
 * reminder (19 calendar sources, busy for 15 minutes) and pushed to their connected Google / Microsoft calendar.
 */
@Injectable()
export class MessageRemindersService {
    private readonly logger = new Logger(MessageRemindersService.name);
    private running = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly notifications: NotificationsService,
        private readonly messages: MessagesService,
        private readonly access: MessagingAccessService,
    ) { }

    private me(ctx: OrgContext) {
        if (!ctx.membership_id) throw new BadRequestException({ message: 'Reminders belong to a member', code: 'membership_required' });
        return ctx.membership_id;
    }

    /** Preset times in the member's zone: later today (+3 h), tomorrow 09:00, next Monday 09:00. */
    private async resolve(ctx: OrgContext, dto: { preset?: string | null; remind_at?: string | null }) {
        if (dto.remind_at) {
            const at = new Date(dto.remind_at);
            if (at.getTime() < Date.now() + 30_000) throw new BadRequestException({ message: 'Pick a time in the future', code: 'remind_at_past' });
            return at;
        }
        const m = ctx.membership_id ? await this.prisma.membership.findUnique({ where: { id: ctx.membership_id }, select: { user: { select: { timezone: true } } } }) : null;
        const zone = m?.user.timezone && DateTime.local().setZone(m.user.timezone).isValid ? m.user.timezone : 'UTC';
        const now = DateTime.now().setZone(zone);
        switch (dto.preset) {
            case 'later_today': return now.plus({ hours: 3 }).startOf('minute').toJSDate();
            case 'tomorrow': return now.plus({ days: 1 }).set({ hour: 9, minute: 0, second: 0, millisecond: 0 }).toJSDate();
            case 'next_week': return now.plus({ weeks: 1 }).startOf('week').set({ hour: 9 }).toJSDate();
            default: throw new BadRequestException({ message: 'Pick a time', code: 'remind_at_required' });
        }
    }

    private view(r: { id: string; message_id: string; remind_at: Date; preset: string | null; note: string | null; status: MessageReminderStatus; triggered_at: Date | null; completed_at: Date | null; created_at: Date; message?: { body_plain: string | null; channel_id: string; parent_message_id: string | null; channel: { name: string | null } } }) {
        const m = r.message;
        return {
            id: r.id, message_id: r.message_id, remind_at: r.remind_at, preset: r.preset, note: r.note, status: r.status, triggered_at: r.triggered_at, completed_at: r.completed_at, created_at: r.created_at,
            ...(m && {
                message_excerpt: (m.body_plain ?? '').replace(/\s+/g, ' ').slice(0, 160),
                channel_id: m.channel_id,
                channel_name: m.channel.name,
                link: m.parent_message_id ? `/messages/c/${m.channel_id}?thread=${m.parent_message_id}` : `/messages/c/${m.channel_id}?message=${r.message_id}`,
            }),
        };
    }

    private readonly include = { message: { select: { body_plain: true, channel_id: true, parent_message_id: true, channel: { select: { name: true } } } } } as const;

    async list(ctx: OrgContext, query: ListMessageRemindersQuery) {
        const me = this.me(ctx);
        const rows = await this.prisma.messageReminder.findMany({
            where: { organization_id: ctx.organization_id, membership_id: me, ...(query.status === 'open' ? { status: { in: OPEN } } : query.status === 'completed' ? { status: MessageReminderStatus.COMPLETED } : { status: { not: MessageReminderStatus.CANCELLED } }), ...(query.message_id && { message_id: query.message_id }), message: { channel: this.access.readableWhere(ctx) } },
            include: this.include,
            orderBy: { remind_at: 'asc' },
            take: 200,
        });
        return { data: rows.map((r) => this.view(r)) };
    }

    async create(ctx: OrgContext, messageId: string, dto: CreateMessageReminderDto) {
        const me = this.me(ctx);
        await this.messages.messageForRead(ctx, messageId);
        const remind_at = await this.resolve(ctx, dto);
        // One open reminder per message: setting it again moves it.
        const open = await this.prisma.messageReminder.findFirst({ where: { membership_id: me, message_id: messageId, status: { in: OPEN } } });
        const row = open
            ? await this.prisma.messageReminder.update({ where: { id: open.id }, data: { remind_at, preset: dto.preset ?? 'custom', note: dto.note ?? open.note, status: MessageReminderStatus.PENDING, triggered_at: null }, include: this.include })
            : await this.prisma.messageReminder.create({ data: { organization_id: ctx.organization_id, membership_id: me, message_id: messageId, remind_at, preset: dto.preset ?? 'custom', note: dto.note ?? null }, include: this.include });
        await this.audit.record(ctx, open ? 'messaging.reminder.updated' : 'messaging.reminder.created', { resource_type: 'message_reminder', resource_id: row.id, metadata: { message_id: messageId, remind_at } });
        this.publish(ctx, open ? 'messaging.reminder.updated' : 'messaging.reminder.created', row.id, me);
        return this.view(row);
    }

    private async own(ctx: OrgContext, id: string) {
        const r = await this.prisma.messageReminder.findFirst({ where: { id, organization_id: ctx.organization_id, membership_id: this.me(ctx) } });
        if (!r) throw new NotFoundException({ message: 'Reminder not found', code: 'message_reminder_not_found' });
        return r;
    }

    async update(ctx: OrgContext, id: string, dto: UpdateMessageReminderDto) {
        const r = await this.own(ctx, id);
        const remind_at = dto.preset || dto.remind_at ? await this.resolve(ctx, dto) : undefined;
        const row = await this.prisma.messageReminder.update({
            where: { id },
            data: { ...(remind_at && { remind_at, preset: dto.preset ?? 'custom', status: r.status === MessageReminderStatus.TRIGGERED ? MessageReminderStatus.SNOOZED : MessageReminderStatus.PENDING, triggered_at: null }), ...(dto.note !== undefined && { note: dto.note }) },
            include: this.include,
        });
        await this.audit.record(ctx, 'messaging.reminder.updated', { resource_type: 'message_reminder', resource_id: id, metadata: { before: { remind_at: r.remind_at, note: r.note }, after: { remind_at: row.remind_at, note: row.note } } });
        this.publish(ctx, 'messaging.reminder.updated', id, r.membership_id);
        return this.view(row);
    }

    async complete(ctx: OrgContext, id: string) {
        const r = await this.own(ctx, id);
        const row = await this.prisma.messageReminder.update({ where: { id }, data: { status: MessageReminderStatus.COMPLETED, completed_at: new Date() }, include: this.include });
        await this.audit.record(ctx, 'messaging.reminder.completed', { resource_type: 'message_reminder', resource_id: id, metadata: { message_id: r.message_id } });
        this.publish(ctx, 'messaging.reminder.completed', id, r.membership_id);
        return this.view(row);
    }

    async remove(ctx: OrgContext, id: string) {
        const r = await this.own(ctx, id);
        await this.prisma.messageReminder.update({ where: { id }, data: { status: MessageReminderStatus.CANCELLED } });
        await this.audit.record(ctx, 'messaging.reminder.cancelled', { resource_type: 'message_reminder', resource_id: id, metadata: { message_id: r.message_id } });
        this.publish(ctx, 'messaging.reminder.cancelled', id, r.membership_id);
        return { success: true };
    }

    private publish(ctx: OrgContext, key: string, id: string, membershipId: string) {
        this.events.publish(ctx, { event_key: key, module: ModuleKey.MESSAGING, entity_kind: 'message_reminder', entity_id: id, payload: { membership_id: membershipId } });
    }

    /** Due reminders → notification to the member; status TRIGGERED (still open until completed). */
    @Interval('message-reminders', 60_000)
    async tick() {
        if (this.running) return;
        this.running = true;
        try {
            const due = await this.prisma.messageReminder.findMany({
                where: { status: { in: [MessageReminderStatus.PENDING, MessageReminderStatus.SNOOZED] }, remind_at: { lte: new Date() } },
                include: this.include,
                take: 200,
            });
            for (const r of due) {
                const v = this.view(r);
                const n = await this.notifications.notify(backgroundContext(r.organization_id), {
                    recipient_membership_ids: [r.membership_id],
                    event_key: 'messaging.message_reminder',
                    module: ModuleKey.MESSAGING,
                    category: NotificationCategory.REMINDER,
                    audience_reason: 'owner',
                    title: r.note ? `Reminder: ${r.note}` : `Reminder: message in ${r.message?.channel.name ? `#${r.message.channel.name}` : 'a conversation'}`,
                    body: v.message_excerpt || null,
                    link: v.link ?? '/messages',
                    entity_type: 'MESSAGE',
                    entity_id: r.message_id,
                    entity_label: v.message_excerpt?.slice(0, 80) || 'Message',
                    idempotency_key: `message-reminder:${r.id}:${r.remind_at.toISOString()}`,
                }).catch((err) => {
                    this.logger.warn(`message reminder ${r.id}: ${(err as Error).message}`);
                    return null;
                });
                const notificationId = n && typeof n === 'object' && 'id' in n ? String((n as { id: unknown }).id) : null;
                await this.prisma.messageReminder.update({ where: { id: r.id }, data: { status: MessageReminderStatus.TRIGGERED, triggered_at: new Date(), notification_id: notificationId } });
            }
        } catch (error) {
            this.logger.warn(`message reminders: ${(error as Error).message}`);
        } finally {
            this.running = false;
        }
    }
}
