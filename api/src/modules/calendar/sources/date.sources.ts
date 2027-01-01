import { Injectable } from '@nestjs/common';
import {
    AccessReviewStatus, ContractReviewDecision, ContractStatus, HandoverStatus, InvoiceStatus, LeaveRequestStatus, LedgerPaymentStatus, LedgerRecordStatus, LedgerRecordType, Prisma, ProjectItemStatus,
    TaskStatusCategory, TicketStatusCategory,
} from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { projectScopeWhere } from '@/modules/projects/utils/projects.utils';
import { TasksService } from '@/modules/tasks/services/tasks.service';
import { PeopleAccessService } from '@/modules/people/common/people-access.service';
import { P as PEOPLE, personName } from '@/modules/people/common/people.utils';
import { taskIdentifier } from '@/modules/tasks/utils/task-number.utils';
import { ticketScopeWhere } from '@/modules/support/common/support-scope.utils';
import { contractScopeWhere } from '@/modules/contracts/shared/contracts.utils';
import { leadScopeWhere } from '@/modules/crm/common/crm-scope.utils';
import { scopeFilter } from '@/shared/authorization/utils/scope-filter.utils';
import { recordKey } from '@/modules/ledger/services/ledger-records.service';
import { ITEM_CAP, dateItem, timedItem } from './calendar-source.types';
import { CalendarItem, CalendarSourceDefinition } from './interfaces/calendar-source.interface';
import { isoDate } from '@/shared/utils/dates/date.utils';

/** @db.Date columns compare on whole UTC days. */
const utcDay = (d: Date) => new Date(`${isoDate(d)}T00:00:00.000Z`);
const range = (from: Date, to: Date) => ({ gte: utcDay(from), lte: utcDay(to) });
const OPEN_INVOICE: InvoiceStatus[] = [InvoiceStatus.OPEN, InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE, InvoiceStatus.SCHEDULED];
const LIVE_CONTRACT: ContractStatus[] = [ContractStatus.FULLY_SIGNED, ContractStatus.ACTIVE, ContractStatus.EXPIRING, ContractStatus.RENEWED];

/**
 * 19 §5 — dates owned by other modules that a member may add to their calendar (CalendarPreference.calendar_sources).
 * Read-only on the calendar; each source reads with the owning module's scope helper and only when the caller holds its
 * read key, so nobody sees a date they could not open in its module. Add a source here to make it selectable.
 */
@Injectable()
export class DateSources {
    constructor(
        private readonly prisma: PrismaService,
        private readonly tasks: TasksService,
        private readonly people: PeopleAccessService,
    ) { }

    definitions(): CalendarSourceDefinition[] {
        return [
            {
                key: 'project_milestones', label: 'Project milestones', description: 'Planned dates of milestones in projects you can see.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('projects.projects.read'),
                list: (ctx, from, to) => this.milestones(ctx, from, to),
            },
            {
                key: 'task_due', label: 'My task due dates', description: 'Due dates of tasks assigned to you.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('tasks.tasks.read'),
                list: (ctx, from, to) => this.taskDue(ctx, from, to),
            },
            {
                key: 'leave', label: 'Approved leave', description: 'Approved leave of the people you can see in People.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can(PEOPLE.leaveReadAll) || ctx.can(PEOPLE.leaveReadOwn),
                list: (ctx, from, to) => this.leave(ctx, from, to),
            },
            {
                key: 'company_holidays', label: 'Company holidays', description: 'Public and company holidays of your organization.', group: 'dates', always_on: false,
                available: (ctx) => !!ctx.membership_id,
                list: (ctx, from, to) => this.holidays(ctx, from, to),
            },
            {
                key: 'project_handovers', label: 'Project handovers', description: 'Scheduled handovers of projects you can see.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('projects.projects.read'),
                list: (ctx, from, to) => this.handovers(ctx, from, to),
            },
            {
                key: 'ticket_due', label: 'Ticket due times', description: 'Due and resolution times of open support tickets assigned to you.', group: 'dates', always_on: false,
                available: (ctx) => !!ctx.membership_id && ctx.can('support.tickets.read'),
                list: (ctx, from, to) => this.tickets(ctx, from, to),
            },
            {
                key: 'contract_dates', label: 'Contract dates', description: 'End, renewal and notice dates of contracts you can see.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('contracts.contracts.read'),
                list: (ctx, from, to) => this.contracts(ctx, from, to),
            },
            {
                key: 'contract_reviews', label: 'Contract reviews', description: 'Contract reviews waiting for your decision.', group: 'dates', always_on: false,
                available: (ctx) => !!ctx.membership_id && ctx.can('contracts.contracts.read'),
                list: (ctx, from, to) => this.contractReviews(ctx, from, to),
            },
            {
                key: 'invoices_due', label: 'Invoice due dates', description: 'Due dates of unpaid customer invoices.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('finance.invoices.read'),
                list: (ctx, from, to) => this.invoices(ctx, from, to),
            },
            {
                key: 'bills_due', label: 'Bill due dates', description: 'Due dates of unpaid expenses and bills.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can(recordKey(LedgerRecordType.EXPENSE, 'read')),
                list: (ctx, from, to) => this.bills(ctx, from, to),
            },
            {
                key: 'lead_follow_ups', label: 'Lead follow-ups', description: 'Next follow-up dates of leads you own.', group: 'dates', always_on: false,
                available: (ctx) => !!ctx.membership_id && ctx.can('crm.leads.read'),
                list: (ctx, from, to) => this.leadFollowUps(ctx, from, to),
            },
            {
                key: 'access_reviews', label: 'Access reviews', description: 'Due dates of access reviews in progress.', group: 'dates', always_on: false,
                available: (ctx) => ctx.can('organizations.access_reviews.read') || ctx.can('organizations.access_reviews.decide'),
                list: (ctx, from, to) => this.accessReviews(ctx, from, to),
            },
        ];
    }

    private async milestones(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.projectMilestone.findMany({
            where: { planned_date: range(from, to), status: { not: ProjectItemStatus.CANCELLED }, project: { organization_id: ctx.organization_id, archived_at: null, ...projectScopeWhere(ctx) } },
            select: { id: true, name: true, planned_date: true, status: true, project: { select: { id: true, name: true } } },
            orderBy: { planned_date: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((m) => dateItem('project_milestones', m.id, {
            title: m.name, start: m.planned_date as Date,
            color: m.status === ProjectItemStatus.AT_RISK ? 'warning' : m.status === ProjectItemStatus.COMPLETED ? 'success' : 'violet',
            link: `/projects/${m.project.id}`, done: m.status === ProjectItemStatus.COMPLETED, detail: m.project.name,
        }));
    }

    private async taskDue(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        if (!ctx.membership_id) return [];
        const rows = await this.prisma.task.findMany({
            where: {
                AND: [
                    { organization_id: ctx.organization_id, archived_at: null, due_date: range(from, to), assignees: { some: { membership_id: ctx.membership_id } } },
                    this.tasks.scopeWhere(ctx),
                    { OR: [{ status_id: null }, { status: { category: { not: TaskStatusCategory.CANCELLED } } }] },
                ],
            },
            select: { id: true, number: true, title: true, due_date: true, completed_at: true, team: { select: { task_key: true } }, project: { select: { name: true } } },
            orderBy: { due_date: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((t) => {
            const ident = taskIdentifier(t);
            return dateItem('task_due', t.id, { title: `${ident} ${t.title}`, start: t.due_date as Date, color: t.completed_at ? 'success' : 'danger', link: `/tasks/${ident}`, done: !!t.completed_at, detail: t.project?.name ?? null });
        });
    }

    private async leave(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.leaveRequest.findMany({
            where: {
                status: LeaveRequestStatus.APPROVED, start_date: { lte: utcDay(to) }, end_date: { gte: utcDay(from) },
                employee: { organization_id: ctx.organization_id, ...this.people.readWhere(ctx, PEOPLE.leaveReadAll, PEOPLE.leaveReadOwn) },
            },
            select: {
                id: true, start_date: true, end_date: true, start_day_part: true, end_day_part: true, leave_type: { select: { name: true } },
                employee: { select: { id: true, preferred_name: true, legal_first_name: true, legal_last_name: true, membership: { select: { user: { select: USER_SUMMARY_SELECT } } } } },
            },
            orderBy: { start_date: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((r) => dateItem('leave', r.id, {
            title: `${personName(r.employee)} · ${r.leave_type.name}`, start: r.start_date, end: r.end_date, color: 'neutral', link: '/people/leave/calendar', done: false,
            detail: r.start_day_part !== 'FULL_DAY' || r.end_day_part !== 'FULL_DAY' ? 'Half day' : null,
        }));
    }

    /** Company holidays (recurring ones repeat every year on the same day). */
    private async holidays(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.companyHoliday.findMany({
            where: { organization_id: ctx.organization_id, OR: [{ date: range(from, to) }, { recurring: true, date: { lte: utcDay(to) } }] },
            select: { id: true, name: true, date: true, recurring: true, is_half_day: true },
            take: ITEM_CAP,
        });
        const out: CalendarItem[] = [];
        for (const h of rows) {
            const dates = h.recurring
                ? [...new Set([from.getUTCFullYear(), to.getUTCFullYear()])].map((y) => new Date(Date.UTC(y, h.date.getUTCMonth(), h.date.getUTCDate()))).filter((d) => d >= utcDay(from) && d <= utcDay(to) && d >= h.date)
                : [h.date];
            for (const d of dates) out.push({ ...dateItem('company_holidays', h.id, { title: h.name, start: d, color: 'success', link: '/people/leave/calendar', done: false, detail: h.is_half_day ? 'Half day' : 'Holiday' }), key: `company_holidays:${h.id}:${isoDate(d)}` });
        }
        return out;
    }

    private async handovers(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.projectHandover.findMany({
            where: { scheduled_at: { gte: from, lt: to }, status: { not: HandoverStatus.CANCELLED }, project: { organization_id: ctx.organization_id, archived_at: null, ...projectScopeWhere(ctx) } },
            select: { id: true, type: true, status: true, scheduled_at: true, project: { select: { id: true, name: true } } },
            take: ITEM_CAP,
        });
        return rows.map((h) => timedItem('project_handovers', h.id, {
            title: `Handover · ${h.project.name}`, starts_at: h.scheduled_at as Date, ends_at: new Date((h.scheduled_at as Date).getTime() + 30 * 60_000),
            color: 'violet', link: `/projects/${h.project.id}`, done: h.status === HandoverStatus.COMPLETED, detail: h.type.replace(/_/g, ' ').toLowerCase(),
        }));
    }

    private async tickets(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.ticket.findMany({
            where: {
                AND: [
                    { organization_id: ctx.organization_id, archived_at: null, merged_into_ticket_id: null, assignee_membership_id: ctx.membership_id ?? '__none__' },
                    { OR: [{ status_id: null }, { status: { category: { notIn: [TicketStatusCategory.RESOLVED, TicketStatusCategory.CLOSED] } } }] },
                    { OR: [{ due_at: { gte: from, lt: to } }, { due_at: null, resolution_due_at: { gte: from, lt: to } }] },
                    ticketScopeWhere(ctx, 'support.tickets.read'),
                ],
            },
            select: { id: true, reference: true, subject: true, due_at: true, resolution_due_at: true },
            take: ITEM_CAP,
        });
        return rows.map((t) => {
            const at = (t.due_at ?? t.resolution_due_at) as Date;
            return timedItem('ticket_due', t.id, { title: `${t.reference} ${t.subject}`, starts_at: at, ends_at: new Date(at.getTime() + 15 * 60_000), color: 'danger', link: `/support/tickets/${t.reference}`, done: false, detail: t.due_at ? 'Ticket due' : 'Resolution due' });
        });
    }

    private async contracts(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const r = range(from, to);
        const rows = await this.prisma.contract.findMany({
            where: { organization_id: ctx.organization_id, archived_at: null, status: { in: LIVE_CONTRACT }, AND: [{ OR: [{ end_date: r }, { renewal_date: r }, { notice_deadline: r }] }, contractScopeWhere(ctx)] },
            select: { id: true, number: true, title: true, end_date: true, renewal_date: true, notice_deadline: true },
            take: ITEM_CAP,
        });
        const inRange = (d: Date | null) => !!d && d >= r.gte && d <= r.lte;
        const out: CalendarItem[] = [];
        for (const c of rows) {
            const add = (d: Date | null, what: string, color: string) => {
                if (inRange(d)) out.push({ ...dateItem('contract_dates', c.id, { title: `${what} · ${c.title}`, start: d as Date, color, link: `/contracts/${c.id}`, done: false, detail: c.number }), key: `contract_dates:${c.id}:${what}` });
            };
            add(c.notice_deadline, 'Notice deadline', 'danger');
            add(c.renewal_date, 'Renewal', 'warning');
            add(c.end_date, 'Ends', 'neutral');
        }
        return out;
    }

    private async contractReviews(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.contractReview.findMany({
            where: { reviewer_membership_id: ctx.membership_id ?? '__none__', decision: ContractReviewDecision.PENDING, due_at: { gte: from, lt: to }, version: { contract: { organization_id: ctx.organization_id, archived_at: null, ...contractScopeWhere(ctx) } } },
            select: { id: true, due_at: true, version: { select: { label: true, contract: { select: { id: true, title: true, number: true } } } } },
            take: ITEM_CAP,
        });
        return rows.map((v) => timedItem('contract_reviews', v.id, {
            title: `Review · ${v.version.contract.title}`, starts_at: v.due_at as Date, ends_at: new Date((v.due_at as Date).getTime() + 15 * 60_000),
            color: 'warning', link: `/contracts/${v.version.contract.id}`, done: false, detail: `${v.version.contract.number} · ${v.version.label}`,
        }));
    }

    private async invoices(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.invoice.findMany({
            where: { organization_id: ctx.organization_id, status: { in: OPEN_INVOICE }, due_date: range(from, to), ...(scopeFilter(ctx, 'finance.invoices.read', { branch: 'branch_id', company: 'company_id', project: 'project_id' }) as Prisma.InvoiceWhereInput) },
            select: { id: true, number: true, due_date: true, amount_due: true, currency: true, status: true, company: { select: { name: true } } },
            orderBy: { due_date: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((i) => dateItem('invoices_due', i.id, {
            title: `${i.number} due · ${i.company?.name ?? 'Customer'}`, start: i.due_date as Date, color: i.status === InvoiceStatus.OVERDUE ? 'danger' : 'info',
            link: `/billing/invoices/${i.id}`, done: false, detail: `${Number(i.amount_due).toLocaleString('en', { maximumFractionDigits: 2 })} ${i.currency}`,
        }));
    }

    private async bills(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const key = recordKey(LedgerRecordType.EXPENSE, 'read');
        const rows = await this.prisma.ledgerRecord.findMany({
            where: {
                organization_id: ctx.organization_id, type: LedgerRecordType.EXPENSE, deleted_at: null, status: { not: LedgerRecordStatus.VOIDED },
                payment_status: { in: [LedgerPaymentStatus.UNPAID, LedgerPaymentStatus.PARTIALLY_PAID, LedgerPaymentStatus.OVERDUE] }, due_date: range(from, to),
                ...(scopeFilter(ctx, key, { branch: 'branch_id', company: 'company_id', project: 'project_id' }) as Prisma.LedgerRecordWhereInput),
            },
            select: { id: true, number: true, description: true, due_date: true, counterparty_name: true, payment_status: true },
            orderBy: { due_date: 'asc' },
            take: ITEM_CAP,
        });
        return rows.map((b) => dateItem('bills_due', b.id, {
            title: `${b.counterparty_name ?? b.description} due`, start: b.due_date as Date, color: b.payment_status === LedgerPaymentStatus.OVERDUE ? 'danger' : 'warning',
            link: `/expenses/records/${b.id}`, done: false, detail: b.number,
        }));
    }

    private async leadFollowUps(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const rows = await this.prisma.crmLead.findMany({
            where: { organization_id: ctx.organization_id, owner_membership_id: ctx.membership_id ?? '__none__', archived_at: null, converted_at: null, next_follow_up_at: { gte: from, lt: to }, ...leadScopeWhere(ctx, 'crm.leads.read') },
            select: { id: true, name: true, next_follow_up_at: true },
            take: ITEM_CAP,
        });
        return rows.map((l) => timedItem('lead_follow_ups', l.id, {
            title: `Follow up · ${l.name}`, starts_at: l.next_follow_up_at as Date, ends_at: new Date((l.next_follow_up_at as Date).getTime() + 15 * 60_000),
            color: 'warning', link: `/crm/leads/${l.id}`, done: false, detail: 'Lead',
        }));
    }

    private async accessReviews(ctx: OrgContext, from: Date, to: Date): Promise<CalendarItem[]> {
        const all = ctx.can('organizations.access_reviews.read');
        const rows = await this.prisma.accessReview.findMany({
            where: {
                organization_id: ctx.organization_id, status: { in: [AccessReviewStatus.DRAFT, AccessReviewStatus.IN_PROGRESS] }, due_at: { gte: from, lt: to },
                ...(!all && { reviewer_membership_ids: { has: ctx.membership_id ?? '__none__' } }),
            },
            select: { id: true, name: true, due_at: true, status: true },
            take: ITEM_CAP,
        });
        return rows.map((a) => dateItem('access_reviews', a.id, { title: `Access review due · ${a.name}`, start: a.due_at, color: 'danger', link: `/admin/access-reviews/${a.id}`, done: false, detail: a.status === AccessReviewStatus.DRAFT ? 'Draft' : 'In progress' }));
    }
}
