import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ContractObligationStatus, ContractRelationKind, ContractRenewalDecisionType, ContractRenewalType, ContractStatus, ExtractionReviewState, ModuleKey, NotificationCategory, OrganizationStatus, Prisma, SignatureRequestStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { addMonths } from '../shared/contracts.utils';
import { dueWindow, reminderWindows } from '../shared/contract-reminders.utils';
import { backgroundContext } from '@/shared/authorization/utils/system-context.utils';
import { addDays, todayUtc, isoDate } from '@/shared/utils/dates/date.utils';
import { LIVE_CONTRACT_STATUSES } from './contracts.constants';

const DAY = 86_400_000;
const ROLLING: ContractRenewalType[] = [ContractRenewalType.AUTOMATIC, ContractRenewalType.EVERGREEN];
const BATCH = 500;

const daysUntil = (d: Date, from: Date) => Math.round((d.getTime() - from.getTime()) / DAY);
const activeOrg: Prisma.ContractWhereInput = { organization: { deleted_at: null, status: { notIn: [OrganizationStatus.PENDING_DELETION, OrganizationStatus.DELETED, OrganizationStatus.ARCHIVED] } } };

/**
 * 04 §5, §50–53 — daily contract lifecycle and reminders (system job, every organization):
 *  1. FULLY_SIGNED contracts whose effective (else start) date has come become ACTIVE.
 *  2. Terminations recorded with a future effective date take effect (TERMINATED, closed).
 *  3. Live contracts past their end (else expiration) date: AUTOMATIC / EVERGREEN renewals roll over to the next term
 *     (unless a do-not-renew decision, a renewal contract or a termination exists); the others become EXPIRED (closed).
 *  4. ACTIVE contracts inside the largest reminder window of their type become EXPIRING (and back when the date moves out).
 *  5. Reminders: the owner when the end date or notice deadline reaches a window of `ContractType.reminder_windows_days`
 *     (`contracts.contract.expiring`), and the responsible member (else the owner) `reminder_days_before` an
 *     obligation's due date (`contracts.obligation.due_soon`). Delivery goes through 14 Notifications (in-app, email
 *     and push per the member's preferences) and the events also trigger automation rules.
 */
@Injectable()
export class ContractLifecycleService {
    private readonly logger = new Logger(ContractLifecycleService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    @Cron(CronExpression.EVERY_DAY_AT_6AM)
    async tick() {
        try {
            const r = await this.run();
            const total = Object.values(r).reduce((a, n) => a + n, 0);
            if (total) this.logger.log(`contract lifecycle: ${JSON.stringify(r)}`);
        } catch (error) {
            this.logger.warn(`contract lifecycle failed: ${(error as Error).message}`);
        }
    }

    /** One pass; `organizationId` limits it to one organization (tests, manual runs). */
    async run(organizationId?: string) {
        const org: Prisma.ContractWhereInput = { ...activeOrg, ...(organizationId && { organization_id: organizationId }), deleted_at: null };
        const now = todayUtc();
        return {
            activated: await this.activate(org, now),
            terminated: await this.applyTerminations(org, now),
            ...(await this.expire(org, now)),
            expiring: await this.markExpiring(org, now),
            contract_reminders: await this.remindContracts(org, now),
            obligation_reminders: await this.remindObligations(organizationId, now),
        };
    }

    private async activate(org: Prisma.ContractWhereInput, now: Date) {
        const rows = await this.prisma.contract.findMany({
            where: { ...org, status: ContractStatus.FULLY_SIGNED, OR: [{ effective_date: { lte: now } }, { effective_date: null, start_date: { lte: now } }, { effective_date: null, start_date: null }] },
            select: { id: true, organization_id: true, number: true, title: true, effective_date: true, start_date: true, owner_membership_id: true, primary_company_id: true, branch_id: true },
            take: BATCH,
        });
        for (const c of rows) {
            const done = await this.prisma.contract.updateMany({ where: { id: c.id, status: ContractStatus.FULLY_SIGNED }, data: { status: ContractStatus.ACTIVE, activated_at: new Date(), effective_date: c.effective_date ?? c.start_date ?? now } });
            if (!done.count) continue;
            const ctx = backgroundContext(c.organization_id);
            await this.audit.record(ctx, 'contract.activated', { resource_type: 'contract', resource_id: c.id, branch_id: c.branch_id, metadata: { from: ContractStatus.FULLY_SIGNED, to: ContractStatus.ACTIVE, automatic: true } });
            this.events.publish(ctx, {
                event_key: 'contracts.contract.activated', module: ModuleKey.CONTRACTS, entity_kind: 'contract', entity_id: c.id,
                payload: { number: c.number, title: c.title, from: ContractStatus.FULLY_SIGNED, to: ContractStatus.ACTIVE },
                activity: { summary: `Contract ${c.number} became active`, entity_label: c.title, company_id: c.primary_company_id, branch_id: c.branch_id },
            });
        }
        return rows.length;
    }

    private async applyTerminations(org: Prisma.ContractWhereInput, now: Date) {
        const rows = await this.prisma.contract.findMany({
            where: { ...org, status: { notIn: [ContractStatus.TERMINATED, ContractStatus.EXPIRED, ContractStatus.CANCELLED, ContractStatus.ARCHIVED, ContractStatus.SUPERSEDED, ContractStatus.RENEWED] }, termination: { effective_date: { lte: now } } },
            select: { id: true, organization_id: true, number: true, title: true, status: true, primary_company_id: true, branch_id: true, termination: { select: { type: true, effective_date: true } } },
            take: BATCH,
        });
        for (const c of rows) {
            await this.prisma.contract.update({ where: { id: c.id }, data: { status: ContractStatus.TERMINATED, closed_at: new Date() } });
            const ctx = backgroundContext(c.organization_id);
            await this.audit.record(ctx, 'contract.termination_effective', { resource_type: 'contract', resource_id: c.id, branch_id: c.branch_id, metadata: { from: c.status, to: ContractStatus.TERMINATED, effective_date: c.termination ? isoDate(c.termination.effective_date) : null, automatic: true } });
            this.events.publish(ctx, {
                event_key: 'contracts.contract.termination_effective', module: ModuleKey.CONTRACTS, entity_kind: 'contract', entity_id: c.id,
                payload: { number: c.number, title: c.title, type: c.termination?.type, effective_date: c.termination ? isoDate(c.termination.effective_date) : null },
                activity: { summary: `Termination of ${c.number} took effect`, entity_label: c.title, company_id: c.primary_company_id, branch_id: c.branch_id },
            });
        }
        return rows.length;
    }

    private async expire(org: Prisma.ContractWhereInput, now: Date) {
        const rows = await this.prisma.contract.findMany({
            where: { ...org, status: { in: LIVE_CONTRACT_STATUSES }, termination: null, OR: [{ end_date: { lt: now } }, { end_date: null, expiration_date: { lt: now } }] },
            select: {
                id: true, organization_id: true, number: true, title: true, status: true, end_date: true, expiration_date: true, renewal_date: true, renewal_type: true, renewal_term_months: true, notice_days: true,
                owner_membership_id: true, primary_company_id: true, branch_id: true,
                renewal_decisions: { orderBy: { decided_at: 'desc' }, take: 1, select: { decision: true } },
                children: { where: { relation_kind: ContractRelationKind.RENEWAL, deleted_at: null, status: { notIn: [ContractStatus.CANCELLED] } }, select: { id: true }, take: 1 },
            },
            take: BATCH,
        });
        let expired = 0;
        let renewed = 0;
        for (const c of rows) {
            const end = (c.end_date ?? c.expiration_date)!;
            const ctx = backgroundContext(c.organization_id);
            const rolls = ROLLING.includes(c.renewal_type) && c.renewal_decisions[0]?.decision !== ContractRenewalDecisionType.DO_NOT_RENEW && !c.children.length;
            if (rolls) {
                const term = c.renewal_term_months && c.renewal_term_months > 0 ? c.renewal_term_months : 12;
                let newEnd = end;
                while (newEnd.getTime() < now.getTime()) newEnd = addDays(addMonths(addDays(newEnd, 1), term), -1);
                await this.prisma.contract.update({
                    where: { id: c.id },
                    data: {
                        ...(c.end_date ? { end_date: newEnd } : { expiration_date: newEnd }),
                        ...(c.renewal_date && { renewal_date: addDays(newEnd, 1) }),
                        notice_deadline: c.notice_days !== null ? addDays(newEnd, -c.notice_days) : undefined,
                        ...(c.status === ContractStatus.EXPIRING && { status: ContractStatus.ACTIVE }),
                        expiry_reminded_window: null, notice_reminded_window: null,
                    },
                });
                await this.audit.record(ctx, 'contract.auto_renewed', { resource_type: 'contract', resource_id: c.id, branch_id: c.branch_id, metadata: { renewal_type: c.renewal_type, term_months: term, before: { end_date: isoDate(end) }, after: { end_date: isoDate(newEnd) }, automatic: true } });
                this.events.publish(ctx, {
                    event_key: 'contracts.contract.auto_renewed', module: ModuleKey.CONTRACTS, entity_kind: 'contract', entity_id: c.id,
                    payload: {
                        number: c.number, title: c.title, previous_end_date: isoDate(end), end_date: isoDate(newEnd), term_months: term,
                        recipient_membership_ids: c.owner_membership_id ? [c.owner_membership_id] : [], notification_category: NotificationCategory.STATUS_CHANGE,
                        notification_title: `${c.number} renewed automatically`, notification_body: `"${c.title}" now runs until ${isoDate(newEnd)}.`, link: `/contracts/${c.id}`,
                    },
                    activity: { summary: `Contract ${c.number} renewed automatically until ${isoDate(newEnd)}`, entity_label: c.title, company_id: c.primary_company_id, branch_id: c.branch_id },
                });
                renewed += 1;
                continue;
            }
            const done = await this.prisma.contract.updateMany({ where: { id: c.id, status: { in: LIVE_CONTRACT_STATUSES } }, data: { status: ContractStatus.EXPIRED, closed_at: new Date() } });
            if (!done.count) continue;
            // A signing still open on an expired contract cannot complete any more.
            await this.prisma.signatureRequest.updateMany({
                where: { contract_id: c.id, status: { in: [SignatureRequestStatus.NOT_SENT, SignatureRequestStatus.SENT, SignatureRequestStatus.DELIVERED, SignatureRequestStatus.VIEWED, SignatureRequestStatus.PARTIALLY_SIGNED] } },
                data: { status: SignatureRequestStatus.CANCELLED, cancelled_at: new Date(), cancel_reason: 'Contract expired' },
            });
            await this.audit.record(ctx, 'contract.expired', { resource_type: 'contract', resource_id: c.id, branch_id: c.branch_id, metadata: { from: c.status, to: ContractStatus.EXPIRED, end_date: isoDate(end), automatic: true } });
            this.events.publish(ctx, {
                event_key: 'contracts.contract.expired', module: ModuleKey.CONTRACTS, entity_kind: 'contract', entity_id: c.id,
                payload: {
                    number: c.number, title: c.title, end_date: isoDate(end),
                    recipient_membership_ids: c.owner_membership_id ? [c.owner_membership_id] : [], notification_category: NotificationCategory.STATUS_CHANGE,
                    notification_title: `${c.number} expired`, notification_body: `"${c.title}" ended on ${isoDate(end)}.`, link: `/contracts/${c.id}`,
                },
                activity: { summary: `Contract ${c.number} expired`, entity_label: c.title, company_id: c.primary_company_id, branch_id: c.branch_id },
            });
            expired += 1;
        }
        return { expired, auto_renewed: renewed };
    }

    /** ACTIVE ↔ EXPIRING by the largest reminder window (an end date moved out of it, e.g. by an edit, makes it ACTIVE again). */
    private async markExpiring(org: Prisma.ContractWhereInput, now: Date) {
        const rows = await this.prisma.contract.findMany({
            where: { ...org, status: { in: [ContractStatus.ACTIVE, ContractStatus.EXPIRING] }, OR: [{ end_date: { gte: now } }, { end_date: null, expiration_date: { gte: now } }, { end_date: null, expiration_date: null }] },
            select: { id: true, organization_id: true, status: true, end_date: true, expiration_date: true, branch_id: true, type: { select: { reminder_windows_days: true } } },
            take: 5000,
        });
        let n = 0;
        for (const c of rows) {
            const windows = reminderWindows(c.type);
            const end = c.end_date ?? c.expiration_date;
            const left = end ? daysUntil(end, now) : null;
            const target = left !== null && windows.length && left <= windows[0] ? ContractStatus.EXPIRING : ContractStatus.ACTIVE;
            if (target === c.status) continue;
            const done = await this.prisma.contract.updateMany({ where: { id: c.id, status: c.status }, data: { status: target } });
            if (!done.count) continue;
            const ctx = backgroundContext(c.organization_id);
            await this.audit.record(ctx, 'contract.status_changed', { resource_type: 'contract', resource_id: c.id, branch_id: c.branch_id, metadata: { from: c.status, to: target, days_left: left, automatic: true } });
            if (target === ContractStatus.EXPIRING) n += 1;
        }
        return n;
    }

    private async remindContracts(org: Prisma.ContractWhereInput, now: Date) {
        const rows = await this.prisma.contract.findMany({
            where: {
                ...org, status: { in: LIVE_CONTRACT_STATUSES }, termination: null, owner_membership_id: { not: null },
                OR: [{ end_date: { gte: now } }, { end_date: null, expiration_date: { gte: now } }, { notice_deadline: { gte: now } }],
            },
            select: {
                id: true, organization_id: true, number: true, title: true, end_date: true, expiration_date: true, notice_deadline: true, renewal_type: true,
                owner_membership_id: true, primary_company_id: true, branch_id: true, expiry_reminded_window: true, notice_reminded_window: true,
                type: { select: { reminder_windows_days: true } },
            },
            take: 5000,
        });
        let n = 0;
        for (const c of rows) {
            const windows = reminderWindows(c.type);
            if (!windows.length) continue;
            const end = c.end_date ?? c.expiration_date;
            for (const kind of ['notice', 'end'] as const) {
                const date = kind === 'end' ? end : c.notice_deadline;
                if (!date) continue;
                const left = daysUntil(date, now);
                const window = dueWindow(windows, left, kind === 'end' ? c.expiry_reminded_window : c.notice_reminded_window);
                if (window === null) continue;
                // Claim the window first so a second instance of the job cannot send it twice.
                const field = kind === 'end' ? 'expiry_reminded_window' : 'notice_reminded_window';
                const claimed = await this.prisma.contract.updateMany({ where: { id: c.id, OR: [{ [field]: null }, { [field]: { gt: window } }] }, data: { [field]: window } });
                if (!claimed.count) continue;
                const ctx = backgroundContext(c.organization_id);
                const when = left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
                const title = kind === 'end' ? `${c.number} ends ${when}` : `Notice deadline for ${c.number} ${when}`;
                const body = kind === 'end'
                    ? `"${c.title}" ends on ${isoDate(date)}. Decide whether to renew it.`
                    : `Give notice by ${isoDate(date)} if "${c.title}" should not ${c.renewal_type === ContractRenewalType.AUTOMATIC || c.renewal_type === ContractRenewalType.EVERGREEN ? 'renew automatically' : 'continue'}.`;
                this.events.publish(ctx, {
                    event_key: 'contracts.contract.expiring', module: ModuleKey.CONTRACTS, entity_kind: 'contract', entity_id: c.id,
                    payload: {
                        number: c.number, title: c.title, kind, date: isoDate(date), days_left: left, window_days: window,
                        recipient_membership_ids: [c.owner_membership_id], notification_category: NotificationCategory.REMINDER,
                        notification_title: title, notification_body: body, link: `/contracts/${c.id}`,
                    },
                    activity: { summary: title, entity_label: c.title, company_id: c.primary_company_id, branch_id: c.branch_id },
                });
                n += 1;
            }
        }
        return n;
    }

    private async remindObligations(organizationId: string | undefined, now: Date) {
        const rows = await this.prisma.contractObligation.findMany({
            where: {
                deleted_at: null, status: { in: [ContractObligationStatus.OPEN, ContractObligationStatus.IN_PROGRESS] }, reminder_days_before: { not: null }, due_date: { gte: now },
                OR: [{ review_state: null }, { review_state: { notIn: [ExtractionReviewState.PENDING_REVIEW, ExtractionReviewState.REJECTED] } }],
                contract: { ...activeOrg, ...(organizationId && { organization_id: organizationId }), deleted_at: null, status: { notIn: [ContractStatus.TERMINATED, ContractStatus.EXPIRED, ContractStatus.CANCELLED, ContractStatus.ARCHIVED] } },
            },
            select: {
                id: true, title: true, due_date: true, reminder_days_before: true, reminded_for_due_date: true, responsible_membership_id: true,
                contract: { select: { id: true, organization_id: true, number: true, title: true, owner_membership_id: true, primary_company_id: true, branch_id: true } },
            },
            take: 5000,
        });
        let n = 0;
        for (const o of rows) {
            const due = o.due_date!;
            const left = daysUntil(due, now);
            if (left > o.reminder_days_before! || (o.reminded_for_due_date && o.reminded_for_due_date.getTime() === due.getTime())) continue;
            const recipient = o.responsible_membership_id ?? o.contract.owner_membership_id;
            const claimed = await this.prisma.contractObligation.updateMany({ where: { id: o.id, OR: [{ reminded_for_due_date: null }, { reminded_for_due_date: { not: due } }] }, data: { reminded_for_due_date: due } });
            if (!claimed.count || !recipient) continue;
            const ctx = backgroundContext(o.contract.organization_id);
            const when = left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
            this.events.publish(ctx, {
                event_key: 'contracts.obligation.due_soon', module: ModuleKey.CONTRACTS, entity_kind: 'contract_obligation', entity_id: o.id,
                payload: {
                    contract_id: o.contract.id, number: o.contract.number, title: o.title, due_date: isoDate(due), days_left: left,
                    recipient_membership_ids: [recipient], notification_category: NotificationCategory.DUE_DATE,
                    notification_title: `Obligation due ${when}: ${o.title}`, notification_body: `${o.contract.number} · ${o.contract.title}. Due on ${isoDate(due)}.`, link: `/contracts/${o.contract.id}`,
                    entity_label: o.title,
                },
            });
            n += 1;
        }
        return n;
    }
}
