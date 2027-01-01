import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationLogService } from '../notification-log.service';
import { NotificationAnalyticsService } from '../notification-analytics.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { NotificationAnalyticsQuery, NotificationAnalyticsQuerySchema } from '../dto/notification-analytics-query.schema';
import { DeliveryQuery, DeliveryQuerySchema, DigestQuery, DigestQuerySchema, EventLogQuery, EventLogQuerySchema } from '../../dto/notification-admin.dto';

export const DELIVERY_ID = { name: 'id', description: 'ID of the notification delivery (UUID).' };

/** 14 §9, §13 — delivery log (sensitive). */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationLogController {
    constructor(
        private readonly log: NotificationLogService,
        private readonly analytics: NotificationAnalyticsService,
    ) { }

    @Get('notification-analytics')
    @RequirePermission('notifications.analytics.read')
    @ApiOperation({
        summary: 'Get notification analytics',
        description: [
            'Returns aggregate notification figures for a date range (default: the last 30 days, at most 90): `totals` (notifications, recipients, read, read rate, actioned, median minutes to read), a `daily` series, per-`channels` outcomes (planned, sent, failed, skipped, digested, pending, expired, opened, clicked with delivery, open and click rates), `skip_reasons`, and the busiest `event_types` and `modules` with read rates.',
            '',
            'Counts only: no titles, bodies, recipients or addresses. `truncated: true` means the daily series was computed from a capped sample. Filter by `module` and `event_key`. Answers `400` `invalid_range` or `range_too_long`.',
        ].join('\n'),
    })
    analyticsSummary(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(NotificationAnalyticsQuerySchema)) q: NotificationAnalyticsQuery) {
        return this.analytics.summary(ctx, q);
    }

    @Get('notification-deliveries')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification deliveries',
        description: [
            'Returns a page of deliveries to channels outside the app (email, SMS and push), newest first: status, `skip_reason`, attempts, sent / delivered / failed / opened times, failure reason, destination address, provider and the notification (title, event key, recipient). The response also has `stats` for the last 24 hours (total, sent, failed, skipped, pending).',
            '',
            'Filter by `status` (comma-separated), `channel`, `skip_reason`, `event_key`, recipient `membership_id` and a `from` / `to` range; `search` matches the notification title and event key. This log shows addresses, so treat it as sensitive.',
        ].join('\n'),
    })
    deliveries(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DeliveryQuerySchema)) q: DeliveryQuery) {
        return this.log.deliveries(ctx, q);
    }

    @Get('notification-deliveries/:id')
    @ApiParam(DELIVERY_ID)
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'Get a notification delivery',
        description: 'Returns one delivery with the notification (title, body, link, recipient), the template and digest used, the rendered body (`null` when the recipient hides previews) and `can_retry`. Every call records the sensitive audit event `notification.delivery_viewed`. Answers `404` `delivery_not_found`, also for deliveries purged by retention.',
    })
    delivery(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.log.delivery(ctx, id);
    }

    @Post('notification-deliveries/:id/retry')
    @ApiParam(DELIVERY_ID)
    @RequirePermission('notifications.deliveries.retry')
    @ApiOperation({
        summary: 'Retry a notification delivery',
        description: [
            'Sends an email, SMS or push delivery again. Retryable: `FAILED` deliveries, deliveries `SKIPPED` because no provider was connected (`CHANNEL_NOT_AVAILABLE`, e.g. after you connect Resend or Twilio) and push deliveries skipped because the member had no device (`NO_DEVICE`). Digest items cannot be retried.',
            '',
            'Answers `409` `delivery_not_retryable` otherwise. Records an audit event, publishes `notification.delivery.retried` and returns the delivery detail.',
        ].join('\n'),
    })
    retry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.log.retry(ctx, id);
    }

    @Get('notification-events')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification events',
        description: 'Returns a page of events the notification engine received, newest first: event key, idempotency key, record, status (`RECEIVED`, `PROCESSING`, `PROCESSED`, `IGNORED`, `FAILED`), number of notifications created, error, actor and timing. Filter by `status`, `event_key` and a `from` / `to` range; `search` matches event key, record label and idempotency key.',
    })
    events(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EventLogQuerySchema)) q: EventLogQuery) {
        return this.log.eventLog(ctx, q);
    }

    @Get('notification-digests')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification digests',
        description: 'Returns a page of digests across members, newest scheduled first: member, frequency, channel, status, item count, period start, scheduled and sent times, failure reason and the communication message that carried it. Filter by `status`, `membership_id` and a `from` / `to` range on the scheduled time.',
    })
    digests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DigestQuerySchema)) q: DigestQuery) {
        return this.log.digests(ctx, q);
    }
}
