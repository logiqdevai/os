import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillingModel, FinanceApprovalEntityType, InvoiceStatus, ModuleKey } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { FinanceApprovalsService } from '@/modules/finance-approvals/finance-approvals.service';
import { InvoiceableTimeEntry } from '@/modules/time/entries/interfaces/time-entries.interface';
import { TimeEntriesService } from '@/modules/time/entries/time-entries.service';
import { InvoicesService } from './invoices.service';
import { AddTimeToInvoiceDto, InvoiceFromTimeDto, InvoiceLineDto } from '../dto/billing.schemas';
import { isoDate } from '@/shared/utils/dates/date.utils';

/** Reading the time entries to bill needs the organization-wide time read key on top of the invoice key. */
export const TIME_BILLING_READ = 'time.entries.read_all';

type Group = { key: string; entries: InvoiceableTimeEntry[] };

const shortDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const hours = (minutes: number) => String(Number((minutes / 60).toFixed(3)));
const memberName = (e: InvoiceableTimeEntry) => {
    const u = e.membership?.user;
    return u ? u.display_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email : null;
};

/**
 * 08 "Project Billing" × 18 §7 — time and materials invoicing. Builds invoice lines from approved, billable, uninvoiced
 * time entries (read and marked through 18's TimeEntriesService, never by writing time tables here) and puts them on a
 * new DRAFT (`createFromTime`) or appends them to an existing draft (`addTime`). Removing a line, deleting the draft or
 * voiding the invoice releases the entries again (InvoicesService → TimeEntriesService.releaseFromInvoice).
 */
@Injectable()
export class InvoiceTimeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly approvals: FinanceApprovalsService,
        private readonly invoices: InvoicesService,
        private readonly time: TimeEntriesService,
    ) { }

    /** POST /finance/invoices/from-time — a new DRAFT (time and materials) for the customer with the selected entries. */
    async createFromTime(ctx: OrgContext, dto: InvoiceFromTimeDto) {
        this.assertTimeRead(ctx);
        const entries = await this.time.invoiceableEntries(ctx, dto.entry_ids);
        const profile = await this.profile(ctx, dto.billing_profile_id);
        this.assertMatches(entries, profile.company_id, profile.currency);
        const projectIds = [...new Set(entries.map((e) => e.project_id))];
        if (!this.invoices.authorizedFor(ctx, 'finance.invoices.create', { company_id: profile.company_id, project_id: projectIds.length === 1 ? projectIds[0] : null })) {
            throw new ForbiddenException({ message: 'This customer is outside your scope', code: 'out_of_scope' });
        }
        const groups = this.group(entries, dto.group_by);
        const lines = await this.lines(ctx, groups, dto.group_by);
        const dates = entries.map((e) => e.date.getTime());
        const period = { start: isoDate(new Date(Math.min(...dates))), end: isoDate(new Date(Math.max(...dates))) };

        const invoiceId = await this.prisma.$transaction(async (tx) => {
            const created = await this.invoices.create(ctx, {
                billing_profile_id: profile.id, project_id: projectIds.length === 1 ? projectIds[0] : null, billing_model: BillingModel.TIME_AND_MATERIALS,
                issue_date: dto.issue_date ?? null, period_start: period.start, period_end: period.end, lines,
            }, { tx });
            const lineIds = (await tx.invoiceLineItem.findMany({ where: { invoice_id: created.id }, orderBy: { sort_order: 'asc' }, select: { id: true } })).map((l) => l.id);
            await this.time.markInvoiced(ctx, tx, created.id, groups.map((g, i) => ({ invoice_line_item_id: lineIds[i], entry_ids: g.entries.map((e) => e.id) })));
            return created.id;
        }, { timeout: 20_000 });
        return this.done(ctx, invoiceId, entries, lines.length, dto.group_by, true);
    }

    /**
     * POST /finance/invoices/:id/time — append the selected entries as lines to a DRAFT of the same customer (and currency).
     * Any change invalidates an earlier approval, as with PATCH.
     */
    async addTime(ctx: OrgContext, invoiceId: string, dto: AddTimeToInvoiceDto) {
        this.assertTimeRead(ctx);
        const draft = await this.invoices.getForWrite(ctx, invoiceId, 'finance.invoices.update');
        if (draft.status !== InvoiceStatus.DRAFT) throw new ConflictException({ message: 'Time can only be added to a draft invoice', code: 'invoice_not_draft' });
        const entries = await this.time.invoiceableEntries(ctx, dto.entry_ids);
        const profile = await this.profile(ctx, draft.billing_profile_id);
        this.assertMatches(entries, profile.company_id, draft.currency);
        const groups = this.group(entries, dto.group_by);
        const lines = await this.lines(ctx, groups, dto.group_by);

        await this.prisma.$transaction(async (tx) => {
            const priced = await this.invoices.priceLines(ctx, lines, profile.reverse_charge || profile.tax_exempt);
            const last = await tx.invoiceLineItem.aggregate({ where: { invoice_id: invoiceId }, _max: { sort_order: true } });
            const start = (last._max.sort_order ?? -1) + 1;
            const lineIds: string[] = [];
            for (const [i, p] of priced.entries()) lineIds.push((await tx.invoiceLineItem.create({ data: { ...p.data, invoice_id: invoiceId, sort_order: start + i }, select: { id: true } })).id);
            await tx.invoice.update({ where: { id: invoiceId }, data: { approved_at: null, approved_by_user_id: null } });
            await this.invoices.retotal(ctx, tx, invoiceId);
            await this.time.markInvoiced(ctx, tx, invoiceId, groups.map((g, i) => ({ invoice_line_item_id: lineIds[i], entry_ids: g.entries.map((e) => e.id) })));
        }, { timeout: 20_000 });
        await this.approvals.cancel(ctx.organization_id, FinanceApprovalEntityType.INVOICE, invoiceId);
        return this.done(ctx, invoiceId, entries, lines.length, dto.group_by, false);
    }

    private assertTimeRead(ctx: OrgContext) {
        if (!ctx.can(TIME_BILLING_READ)) throw new ForbiddenException({ message: `Billing time needs ${TIME_BILLING_READ}`, code: 'permission_denied', permissions: [TIME_BILLING_READ] });
    }

    private async profile(ctx: OrgContext, id: string) {
        const profile = await this.prisma.billingProfile.findFirst({
            where: { id, organization_id: ctx.organization_id },
            select: { id: true, company_id: true, currency: true, reverse_charge: true, tax_exempt: true },
        });
        if (!profile) throw new NotFoundException({ message: 'Billing profile not found', code: 'billing_profile_not_found' });
        return profile;
    }

    /** Every entry must be on a project of the invoiced customer and priced in the invoice currency (or have no rate). */
    private assertMatches(entries: InvoiceableTimeEntry[], companyId: string, currency: string) {
        const wrongCustomer = entries.filter((e) => e.project?.company_id !== companyId).map((e) => e.id);
        if (wrongCustomer.length) {
            throw new BadRequestException({ message: 'Some of the time is not on a project of this customer', code: 'entries_customer_mismatch', entry_ids: wrongCustomer });
        }
        const wrongCurrency = entries.filter((e) => e.billing_currency && e.billing_currency !== currency).map((e) => e.id);
        if (wrongCurrency.length) {
            throw new BadRequestException({ message: `Some of the time is priced in another currency than the invoice (${currency})`, code: 'entries_currency_mismatch', entry_ids: wrongCurrency });
        }
    }

    private async lines(ctx: OrgContext, groups: Group[], by: AddTimeToInvoiceDto['group_by']) {
        const defaultTax = await this.prisma.taxRate.findFirst({ where: { organization_id: ctx.organization_id, is_active: true, is_default: true }, select: { id: true } });
        return groups.map((g) => this.line(g, by, defaultTax?.id ?? null));
    }

    private async done(ctx: OrgContext, invoiceId: string, entries: InvoiceableTimeEntry[], lineCount: number, groupBy: AddTimeToInvoiceDto['group_by'], newDraft: boolean) {
        const minutes = entries.reduce((s, e) => s + e.billable_minutes, 0);
        await this.audit.record(ctx, 'finance.invoice.time_added', { resource_type: 'invoice', resource_id: invoiceId, metadata: { entry_count: entries.length, billable_minutes: minutes, lines: lineCount, group_by: groupBy, new_draft: newDraft } });
        this.events.publish(ctx, { event_key: 'finance.invoice.time_added', module: ModuleKey.FINANCE, entity_kind: 'invoice', entity_id: invoiceId, payload: { entry_count: entries.length, billable_minutes: minutes, new_draft: newDraft } });
        return this.invoices.findOne(ctx, invoiceId);
    }

    /** One group per project (default), project + activity, or entry; a different billing rate always starts a new group. */
    private group(entries: InvoiceableTimeEntry[], by: AddTimeToInvoiceDto['group_by']): Group[] {
        const groups = new Map<string, Group>();
        for (const e of entries) {
            const rate = e.billing_rate_amount?.toString() ?? 'none';
            const key = by === 'entry' ? e.id : by === 'activity' ? `${e.project_id}|${e.activity_type_id ?? '-'}|${rate}` : `${e.project_id}|${rate}`;
            const g = groups.get(key) ?? { key, entries: [] };
            g.entries.push(e);
            groups.set(key, g);
        }
        return [...groups.values()];
    }

    private line(g: Group, by: AddTimeToInvoiceDto['group_by'], taxRateId: string | null): InvoiceLineDto {
        const first = g.entries[0];
        const minutes = g.entries.reduce((s, e) => s + e.billable_minutes, 0);
        const from = g.entries[0].date;
        const to = g.entries[g.entries.length - 1].date;
        const span = isoDate(from) === isoDate(to) ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`;
        const project = first.project?.name ?? 'Time';
        let description: string;
        if (by === 'entry') {
            const task = first.task ? `${first.task.team?.task_key ? `${first.task.team.task_key}-` : ''}${first.task.number} ${first.task.title}` : null;
            description = [project, first.description || task || first.activity_type?.name, memberName(first)].filter(Boolean).join(' · ');
        } else {
            description = [project, by === 'activity' ? first.activity_type?.name ?? 'Other work' : null].filter(Boolean).join(' · ');
        }
        return {
            description: `${description} (${span})`.slice(0, 1000),
            quantity: hours(minutes),
            unit: 'h',
            unit_amount: first.billing_rate_amount?.toString() ?? '0',
            tax_rate_id: taxRateId,
            tax_percent: taxRateId ? null : '0',
            period_start: isoDate(from),
            period_end: isoDate(to),
        };
    }
}
