import { BadRequestException, Injectable } from '@nestjs/common';
import { ModuleKey, NotificationChannel, NotificationDeliveryStatus, NotificationSkipReason, Prisma } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 90;
/** Rows read for the daily series and time-to-read; above this the series is marked `truncated`. */
const MAX_ROWS = 200_000;

export const NotificationAnalyticsQuerySchema = z.object({
    from: z.string().regex(DATE).optional().meta({ description: 'First day of the range (`YYYY-MM-DD`, UTC). Defaults to 29 days before `to`.', example: '2026-12-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Last day of the range (`YYYY-MM-DD`, UTC). Defaults to today. The range may span at most 90 days.', example: '2026-12-31' }),
    module: z.nativeEnum(ModuleKey).optional().describe('Only notifications from this module.'),
    event_key: z.string().max(120).optional().describe('Only notifications of this event key (exact match).'),
});
export type NotificationAnalyticsQuery = z.infer<typeof NotificationAnalyticsQuerySchema>;

const SENT: NotificationDeliveryStatus[] = [NotificationDeliveryStatus.SENT, NotificationDeliveryStatus.DELIVERED];
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * 14 §16 — notification analytics for administrators: volume, in-app read rate and time to read, per-channel delivery
 * outcomes (sent, failed, skipped with reason, digested, opened, clicked), and the busiest event types and modules.
 * Aggregates only: no titles, bodies, recipients or addresses (those stay in the sensitive delivery log).
 */
@Injectable()
export class NotificationAnalyticsService {
    constructor(private readonly prisma: PrismaService) { }

    private range(q: NotificationAnalyticsQuery) {
        const today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
        const to = q.to ? new Date(`${q.to}T00:00:00.000Z`) : today;
        const from = q.from ? new Date(`${q.from}T00:00:00.000Z`) : new Date(to.getTime() - 29 * 86_400_000);
        if (from > to) throw new BadRequestException({ message: 'The start date must be before the end date', code: 'invalid_range', field: 'from' });
        const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
        if (days > MAX_DAYS) throw new BadRequestException({ message: `Pick a range of at most ${MAX_DAYS} days`, code: 'range_too_long', field: 'from' });
        return { from, to, end: new Date(to.getTime() + 86_400_000), days };
    }

    async summary(ctx: OrgContext, q: NotificationAnalyticsQuery) {
        const { from, to, end, days } = this.range(q);
        const where: Prisma.NotificationWhereInput = {
            organization_id: ctx.organization_id,
            created_at: { gte: from, lt: end },
            ...(q.module && { module: q.module }),
            ...(q.event_key && { event_key: q.event_key }),
        };
        const read: Prisma.NotificationWhereInput = { ...where, read_at: { not: null } };
        const deliveryWhere: Prisma.NotificationDeliveryWhereInput = {
            organization_id: ctx.organization_id,
            created_at: { gte: from, lt: end },
            ...((q.module || q.event_key) && { notification: { ...(q.module && { module: q.module }), ...(q.event_key && { event_key: q.event_key }) } }),
        };

        const [total, readCount, actioned, recipients, byEvent, byEventRead, byModule, byModuleRead, byChannelStatus, opened, clicked, skips, rows] = await Promise.all([
            this.prisma.notification.count({ where }),
            this.prisma.notification.count({ where: read }),
            this.prisma.notification.count({ where: { ...where, action_taken_at: { not: null } } }),
            this.prisma.notification.groupBy({ by: ['recipient_membership_id'], where: { ...where, recipient_membership_id: { not: null } } }),
            this.prisma.notification.groupBy({ by: ['event_key', 'module'], where, _count: { _all: true }, orderBy: { _count: { event_key: 'desc' } }, take: 15 }),
            this.prisma.notification.groupBy({ by: ['event_key'], where: read, _count: { _all: true } }),
            this.prisma.notification.groupBy({ by: ['module'], where, _count: { _all: true } }),
            this.prisma.notification.groupBy({ by: ['module'], where: read, _count: { _all: true } }),
            this.prisma.notificationDelivery.groupBy({ by: ['channel', 'status'], where: deliveryWhere, _count: { _all: true } }),
            this.prisma.notificationDelivery.groupBy({ by: ['channel'], where: { ...deliveryWhere, opened_at: { not: null } }, _count: { _all: true } }),
            this.prisma.notificationDelivery.groupBy({ by: ['channel'], where: { ...deliveryWhere, clicked_at: { not: null } }, _count: { _all: true } }),
            this.prisma.notificationDelivery.groupBy({ by: ['channel', 'skip_reason'], where: { ...deliveryWhere, status: NotificationDeliveryStatus.SKIPPED }, _count: { _all: true } }),
            this.prisma.notification.findMany({ where, select: { created_at: true, read_at: true }, take: MAX_ROWS, orderBy: { created_at: 'asc' } }),
        ]);

        // Daily volume and reads (UTC days), and minutes from arrival to read.
        const daily = new Map<string, { date: string; created: number; read: number }>();
        for (let i = 0; i < days; i++) {
            const d = isoDay(new Date(from.getTime() + i * 86_400_000));
            daily.set(d, { date: d, created: 0, read: 0 });
        }
        const readMinutes: number[] = [];
        for (const r of rows) {
            const day = daily.get(isoDay(r.created_at));
            if (day) day.created++;
            if (r.read_at) {
                if (day) day.read++;
                readMinutes.push(Math.max(0, (r.read_at.getTime() - r.created_at.getTime()) / 60000));
            }
        }
        readMinutes.sort((a, b) => a - b);
        const median = readMinutes.length ? Math.round(readMinutes[Math.floor((readMinutes.length - 1) / 2)]) : null;

        // Per channel: everything that was planned for it, and what happened. IN_APP is the inbox itself.
        const channels = Object.values(NotificationChannel).map((channel) => {
            const of = (s: NotificationDeliveryStatus[]) => byChannelStatus.filter((r) => r.channel === channel && s.includes(r.status)).reduce((n, r) => n + r._count._all, 0);
            const planned = byChannelStatus.filter((r) => r.channel === channel).reduce((n, r) => n + r._count._all, 0);
            const sent = of(SENT);
            const failed = of([NotificationDeliveryStatus.FAILED]);
            const skipped = of([NotificationDeliveryStatus.SKIPPED]);
            const digested = of([NotificationDeliveryStatus.DIGESTED]);
            const pending = of([NotificationDeliveryStatus.PENDING, NotificationDeliveryStatus.QUEUED]);
            const openedN = opened.find((r) => r.channel === channel)?._count._all ?? 0;
            const clickedN = clicked.find((r) => r.channel === channel)?._count._all ?? 0;
            return {
                channel, planned, sent, failed, skipped, digested, pending,
                expired: of([NotificationDeliveryStatus.EXPIRED, NotificationDeliveryStatus.CANCELLED]),
                opened: openedN, clicked: clickedN,
                delivery_rate: pct(sent, sent + failed), open_rate: pct(openedN, sent), click_rate: pct(clickedN, sent),
            };
        }).filter((c) => c.planned > 0 || c.channel === NotificationChannel.IN_APP);
        const inApp = channels.find((c) => c.channel === NotificationChannel.IN_APP);
        if (inApp && !inApp.planned) Object.assign(inApp, { planned: total, sent: total, delivery_rate: total ? 100 : null });

        const skipReasons = Object.values(NotificationSkipReason)
            .map((reason) => ({
                reason,
                count: skips.filter((s) => s.skip_reason === reason).reduce((n, s) => n + s._count._all, 0),
                by_channel: Object.fromEntries(skips.filter((s) => s.skip_reason === reason).map((s) => [s.channel, s._count._all])),
            }))
            .filter((r) => r.count > 0)
            .sort((a, b) => b.count - a.count);

        const readByEvent = new Map(byEventRead.map((r) => [r.event_key, r._count._all]));
        const readByModule = new Map(byModuleRead.map((r) => [r.module, r._count._all]));
        const types = await this.prisma.notificationEventType.findMany({
            where: { key: { in: byEvent.map((e) => e.event_key) }, OR: [{ organization_id: ctx.organization_id }, { organization_id: null }] },
            select: { key: true, name: true, organization_id: true },
        });
        const nameOf = (key: string) => (types.find((t) => t.key === key && t.organization_id) ?? types.find((t) => t.key === key))?.name ?? key;

        return {
            from: isoDay(from),
            to: isoDay(to),
            totals: {
                notifications: total,
                recipients: recipients.length,
                read: readCount,
                read_rate: pct(readCount, total),
                actioned,
                median_minutes_to_read: median,
            },
            daily: [...daily.values()],
            truncated: rows.length >= MAX_ROWS,
            channels,
            skip_reasons: skipReasons,
            event_types: byEvent.map((e) => ({ event_key: e.event_key, name: nameOf(e.event_key), module: e.module, count: e._count._all, read: readByEvent.get(e.event_key) ?? 0, read_rate: pct(readByEvent.get(e.event_key) ?? 0, e._count._all) })),
            modules: byModule
                .map((m) => ({ module: m.module, count: m._count._all, read: readByModule.get(m.module) ?? 0, read_rate: pct(readByModule.get(m.module) ?? 0, m._count._all) }))
                .sort((a, b) => b.count - a.count),
        };
    }
}
