import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MembershipStatus, ModuleKey, NotificationCategory, NotificationPriority } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { integrationUsageEvents, monthToDateUsage } from './integration-usage.utils';
import { backgroundContext } from '@/shared/authorization/utils/system-context.utils';

/** Who is told: the people who can change the limit (Admin → Integrations). */
const MANAGE_PERMISSION = 'organizations.integrations.manage';
/** Percent of `monthly_spend_limit_usd`, highest first. */
const THRESHOLDS = [100, 80] as const;
export const SPEND_THRESHOLD_EVENT = 'organizations.integration.spend_threshold_reached';

const usd = (micros: number) => `$${(micros / 1_000_000).toFixed(2)}`;

/**
 * 01 §157 — spend-limit alerts. After usage is recorded, compares the connection's month-to-date estimated spend with its
 * `usage_limits.monthly_spend_limit_usd` and, when it crosses 80% or 100%, tells every active member who can manage
 * integrations: in-app + email through the event bus (14 fan-out, catalog entry `organizations.integration.spend_threshold_reached`,
 * which also reaches automation rules and outbound webhooks). Members' notification preferences apply. Triggered by the
 * `cost_recorded` signal of the usage writer (OrgAiService.recordUsage), off the request path.
 * Each threshold is sent at most once per connection and month (`spend_alert_month` / `spend_alert_percent`, claimed atomically);
 * changing the limit clears that state. Never blocks or fails the AI call that triggered it.
 */
@Injectable()
export class IntegrationSpendAlertsService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(IntegrationSpendAlertsService.name);
    private readonly listener = (connectionId: string) => this.checkAsync(connectionId);

    constructor(
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly events: EventsService,
        private readonly audit: AuditService,
    ) { }

    onModuleInit() {
        integrationUsageEvents.on('cost_recorded', this.listener);
    }

    onModuleDestroy() {
        integrationUsageEvents.off('cost_recorded', this.listener);
    }

    /** Fire-and-forget: runs after the caller returns. */
    checkAsync(connectionId: string) {
        setImmediate(() => this.check(connectionId).catch((error) => this.logger.warn(`spend alert check failed: ${(error as Error).message}`)));
    }

    async check(connectionId: string) {
        const conn = await this.prisma.integrationConnection.findUnique({
            where: { id: connectionId },
            select: { id: true, organization_id: true, name: true, provider: true, branch_id: true, usage_limits: true, spend_alert_month: true, spend_alert_percent: true },
        });
        const limit = Number((conn?.usage_limits as { monthly_spend_limit_usd?: number | null } | null)?.monthly_spend_limit_usd ?? 0);
        if (!conn || !(limit > 0)) return;

        const usage = await monthToDateUsage(this.prisma, conn.id);
        const limitMicros = limit * 1_000_000;
        const threshold = THRESHOLDS.find((t) => usage.cost_micros >= (limitMicros * t) / 100);
        if (!threshold) return;
        const month = usage.since;
        const sameMonth = conn.spend_alert_month?.getTime() === month.getTime();
        if (sameMonth && (conn.spend_alert_percent ?? 0) >= threshold) return;

        // Claim the threshold atomically so concurrent AI calls send it once.
        const claimed = await this.prisma.integrationConnection.updateMany({
            where: { id: conn.id, OR: [{ spend_alert_month: null }, { spend_alert_month: { not: month } }, { spend_alert_percent: null }, { spend_alert_percent: { lt: threshold } }] },
            data: { spend_alert_month: month, spend_alert_percent: threshold },
        });
        if (!claimed.count) return;

        const recipients = await this.managers(conn.organization_id);
        const reached = threshold === 100;
        const spent = usd(usage.cost_micros);
        const cap = usd(limitMicros);
        const monthKey = month.toISOString().slice(0, 7);
        const title = reached ? `AI spend limit reached: ${conn.name}` : `AI spend at 80% of the limit: ${conn.name}`;
        const body = reached
            ? `${conn.name} has spent an estimated ${spent} of its ${cap} monthly limit. AI features that use it are paused until the 1st of next month (UTC) or until you raise or remove the limit.`
            : `${conn.name} has spent an estimated ${spent} of its ${cap} monthly limit. AI features pause when it reaches 100%.`;
        const ctx = backgroundContext(conn.organization_id);
        const payload = {
            provider: conn.provider,
            name: conn.name,
            threshold_percent: threshold,
            monthly_spend_limit_usd: limit,
            month_to_date_usd: usage.cost_micros / 1_000_000,
            month: monthKey,
            recipient_membership_ids: recipients,
            notification_title: title,
            notification_body: body,
            notification_category: NotificationCategory.BILLING,
            notification_priority: reached ? NotificationPriority.IMPORTANT : NotificationPriority.NORMAL,
            entity_label: conn.name,
            link: `/admin/integrations/${conn.id}`,
        };
        this.events.publish(ctx, {
            event_key: SPEND_THRESHOLD_EVENT,
            module: ModuleKey.ADMINISTRATION,
            entity_kind: 'integration_connection',
            entity_id: conn.id,
            payload,
            dedupe_key: `integration_spend:${conn.id}:${monthKey}:${threshold}`,
        });
        this.audit.recordAsync(ctx, 'integration.spend_threshold_reached', {
            resource_type: 'integration_connection',
            resource_id: conn.id,
            branch_id: conn.branch_id,
            metadata: { provider: conn.provider, threshold_percent: threshold, monthly_spend_limit_usd: limit, month_to_date_usd: payload.month_to_date_usd, month: monthKey, notified: recipients.length },
        });
    }

    /** Active members whose effective permissions (central authorization service) include managing integrations. */
    private async managers(organizationId: string): Promise<string[]> {
        const members = await this.prisma.membership.findMany({ where: { organization_id: organizationId, status: MembershipStatus.ACTIVE }, select: { id: true } });
        const ids: string[] = [];
        for (const m of members) {
            const effective = await this.authorization.effectiveFor({ organization_id: organizationId, membership_id: m.id });
            if (effective.permissions[MANAGE_PERMISSION]) ids.push(m.id);
        }
        return ids;
    }
}
