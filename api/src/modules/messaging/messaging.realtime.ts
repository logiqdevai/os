import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ACTIVE_MEMBER } from './services/messaging-access.service';
import { ChannelCallsService } from './services/calls.service';
import { PresenceService } from './services/presence.service';
import { channelTopic } from './services/messaging-realtime.service';

/** How often stored "online" flags are checked against live connections (catches API instances that crashed). */
const RECONCILE_MS = 60_000;
/** A member whose stream drops stays in their huddles this long, so a reconnect (network blip, API redeploy) keeps them in. */
const CALL_LEAVE_GRACE_MS = 20_000;

/**
 * Wires Messaging into the shared realtime layer: a new connection joins the topics of the member's channels, presence
 * follows the member's connections (first open → ACTIVE, last close → OFFLINE, on any instance), and a member who goes
 * offline leaves the huddles they were still listed in after a short grace period (so a huddle ends when everyone has
 * gone, but a quick reconnect does not drop anyone).
 */
@Injectable()
export class MessagingRealtimeLifecycle implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(MessagingRealtimeLifecycle.name);
    private timer: NodeJS.Timeout | null = null;
    private readonly pendingLeaves = new Map<string, NodeJS.Timeout>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly realtime: RealtimeService,
        private readonly presence: PresenceService,
        private readonly calls: ChannelCallsService,
    ) { }

    onModuleInit() {
        this.realtime.registerTopicResolver(async (ctx) => {
            if (!ctx.membership_id || !ctx.can('messaging.channels.read')) return [];
            const rows = await this.prisma.channelMember.findMany({
                where: { membership_id: ctx.membership_id, ...ACTIVE_MEMBER, channel: { organization_id: ctx.organization_id, status: { not: 'DELETED' } } },
                select: { channel_id: true },
            });
            return rows.map((r) => channelTopic(r.channel_id));
        });

        this.realtime.onMemberPresence(async ({ organization_id, membership_id, online, connection }) => {
            if (!connection.ctx.can('messaging.channels.read')) return;
            await this.presence.setOnline(organization_id, membership_id, online);
            clearTimeout(this.pendingLeaves.get(membership_id));
            this.pendingLeaves.delete(membership_id);
            if (online) return;
            this.pendingLeaves.set(membership_id, setTimeout(() => {
                this.pendingLeaves.delete(membership_id);
                void this.realtime.isMemberOnline(membership_id)
                    .then((back) => (back ? undefined : this.leaveCalls(connection.ctx)))
                    .catch((e: Error) => this.logger.warn(`leave calls on disconnect failed: ${e.message}`));
            }, CALL_LEAVE_GRACE_MS));
        });

        this.timer = setInterval(() => void this.reconcile(), RECONCILE_MS);
        setTimeout(() => void this.reconcile(), 10_000);
    }

    onModuleDestroy() {
        if (this.timer) clearInterval(this.timer);
        for (const t of this.pendingLeaves.values()) clearTimeout(t);
        this.pendingLeaves.clear();
    }

    /** Huddles this member is still listed in (presence-only participants included). */
    private async leaveCalls(ctx: OrgContext) {
        const live = await this.prisma.channelCallParticipant.findMany({
            where: { membership_id: ctx.membership_id, joined_at: { not: null }, left_at: null, call: { organization_id: ctx.organization_id, status: { in: ['RINGING', 'IN_PROGRESS'] } } },
            select: { call_id: true },
        });
        for (const p of live) await this.calls.leave(ctx, p.call_id).catch((e: Error) => this.logger.warn(`leave call on disconnect failed: ${e.message}`));
    }

    /** Stored-online members without any live connection (their API instance stopped) are set offline. */
    private async reconcile() {
        try {
            for (const row of await this.presence.storedOnline()) {
                if (!(await this.realtime.isMemberOnline(row.membership_id))) await this.presence.setOnline(row.organization_id, row.membership_id, false);
            }
        } catch (error) {
            this.logger.warn(`presence reconcile failed: ${(error as Error).message}`);
        }
    }
}
