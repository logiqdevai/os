import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ModuleKey, NotificationCategory } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { DocumentsService } from '@/modules/files/services/documents.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { UNSENT_STATUSES } from '../utils/message-status.utils';
import { MessagesService, SCHEDULE_FAILURES } from './messages.service';
import { MessagingGovernanceService } from './governance.service';
import { backgroundContext } from '@/shared/authorization/utils/system-context.utils';

/** Deliveries stuck in SENDING longer than this (an instance stopped mid-way) are scheduled again. */
const STUCK_MS = 5 * 60_000;

/**
 * 12 §11 Message timers, every 10 seconds: sends scheduled messages that are due and wipes self-destructing ones whose
 * time came. The database is the record; each message is claimed atomically, so several API instances can run this.
 * Browsers also hide a self-destructing message at its exact second, so the sweep interval is never visible.
 */
@Injectable()
export class MessageTimersService {
    private readonly logger = new Logger(MessageTimersService.name);
    private running = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly messages: MessagesService,
        private readonly governance: MessagingGovernanceService,
        private readonly documents: DocumentsService,
        private readonly notifications: NotificationsService,
    ) { }

    @Interval('message-timers', 10_000)
    async tick() {
        if (this.running) return;
        this.running = true;
        try {
            await this.deliverDue();
            await this.expireDue();
        } catch (error) {
            this.logger.warn(`message timers: ${(error as Error).message}`);
        } finally {
            this.running = false;
        }
    }

    private async deliverDue() {
        const now = new Date();
        await this.prisma.message.updateMany({ where: { status: 'SENDING', scheduled_for: { not: null }, updated_at: { lt: new Date(now.getTime() - STUCK_MS) } }, data: { status: 'SCHEDULED' } });
        const due = await this.prisma.message.findMany({ where: { status: 'SCHEDULED', scheduled_for: { lte: now } }, select: { id: true }, orderBy: { scheduled_for: 'asc' }, take: 100 });
        for (const { id } of due) {
            try {
                const res = await this.messages.deliverScheduled(id);
                if (res.status === 'FAILED' && res.author_membership_id) await this.notifyFailure(res.message, res.reason, res.author_membership_id);
            } catch (error) {
                this.logger.warn(`scheduled message ${id}: ${(error as Error).message}`);
            }
        }
    }

    private async notifyFailure(message: { id: string; channel_id: string }, reason: string, authorId: string) {
        const org = await this.prisma.message.findUnique({ where: { id: message.id }, select: { organization_id: true } });
        if (!org) return;
        await this.notifications.notify(backgroundContext(org.organization_id), {
            recipient_membership_ids: [authorId],
            event_key: 'messaging.message.schedule_failed',
            module: ModuleKey.MESSAGING,
            category: NotificationCategory.REMINDER,
            audience_reason: 'owner',
            title: 'Your scheduled message was not sent',
            body: SCHEDULE_FAILURES[reason] ?? null,
            link: '/messages/scheduled',
            entity_type: 'MESSAGE',
            entity_id: message.id,
            entity_label: 'Scheduled message',
            idempotency_key: `message-schedule-failed:${message.id}:${reason}`,
        }).catch((err) => this.logger.warn(`schedule failure notice ${message.id}: ${(err as Error).message}`));
    }

    private async expireDue() {
        const due = await this.prisma.message.findMany({
            where: { expires_at: { lte: new Date() }, deleted_at: null, status: { notIn: UNSENT_STATUSES } },
            select: { id: true, organization_id: true },
            orderBy: { expires_at: 'asc' },
            take: 200,
        });
        const holdsByOrg = new Map<string, Awaited<ReturnType<MessagingGovernanceService['heldWhere']>>>();
        for (const m of due) {
            try {
                if (!holdsByOrg.has(m.organization_id)) holdsByOrg.set(m.organization_id, await this.governance.heldWhere(m.organization_id));
                const holds = holdsByOrg.get(m.organization_id)!;
                const held = holds.length > 0 && (await this.prisma.message.count({ where: { id: m.id, OR: holds } })) > 0;
                const res = await this.messages.expireMessage(m.id, held);
                if (res?.document_ids.length) await this.documents.purgeEphemeral(backgroundContext(res.organization_id), res.document_ids);
            } catch (error) {
                this.logger.warn(`self-destructing message ${m.id}: ${(error as Error).message}`);
            }
        }
    }
}
