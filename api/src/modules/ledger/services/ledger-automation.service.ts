import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { z } from 'zod';
import { FinancialPeriodStatus, LedgerCategoryKind, LedgerPaymentStatus, LedgerRecordStatus, LedgerRecordType, MembershipStatus, ModuleKey, Prisma, RecurringExpenseStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { generateOrgAiObject, orgAiConfigured } from '@/integrations/ai/utils/org-ai-structured.utils';
import { addDays, todayUtc } from '@/modules/finance-shared/money.utils';
import { systemContext } from '@/modules/finance-shared/system-context.utils';
import { LedgerConfigService } from './ledger-config.service';
import { LedgerReportsService } from './ledger-reports.service';
import { recordKey } from './ledger-records.service';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const money = (v: Prisma.Decimal | number | string, currency: string) => `${Number(v).toFixed(2)} ${currency}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Lines listed in one notification body; the rest is summarized as "and N more". */
const LIST_MAX = 5;
/** AI categorization: records per model call, and the confidence (0–100) needed to set the category. */
const AI_BATCH = 25;
const AI_APPLY_CONFIDENCE = 60;

interface Scoped { branch_id: string | null; company_id: string | null; project_id: string | null }

const AiCategorySchema = z.object({
    items: z.array(z.object({
        record_id: z.string().describe('Id of the expense record, exactly as given.'),
        category_id: z.string().nullable().describe('Id of the best matching category from the list (a subcategory when one fits), or null when none fits.'),
        confidence: z.number().describe('How sure you are, 0 to 100.'),
        reason: z.string().describe('One short sentence explaining the choice.'),
    })),
});

/**
 * 09 "Automation" and "AI Financial Assistant" — the ledger settings that act on their own:
 * - `upcoming_expense_reminder_days`: reminds the members who can read expenses about unpaid expense records and recurring
 *   expenses due in that many days (0 = off).
 * - `overdue_check_enabled`: tells the members who can read income / expenses about records that became overdue yesterday.
 *   The OVERDUE payment status itself always follows the due date (LedgerPlanningService.nightly, recomputePayment).
 * - `monthly_summary_enabled`: on the 1st, sends last month's income, expenses, profit and VAT to the members with
 *   organization-wide finance.profit_loss.read.
 * - `ai_enabled` + `ai_auto_categorize`: new expense records without a category are categorized with the organization's
 *   own AI connection (BYOK); the suggestion is stored in `ai_suggestions` and applied when the model is confident.
 * Notices go through 14 Notifications (event payload `recipient_membership_ids`), one per member, listing only the
 * records inside that member's scope (central authorization service).
 */
@Injectable()
export class LedgerAutomationService {
    private readonly logger = new Logger(LedgerAutomationService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly config: LedgerConfigService,
        private readonly reports: LedgerReportsService,
    ) { }

    // =============================================================================================
    // Recipients
    // =============================================================================================

    /** Active members of the organization holding `key` (any scope), with their authorization context. */
    private async holders(organizationId: string, key: string): Promise<OrgContext[]> {
        const members = await this.prisma.membership.findMany({ where: { organization_id: organizationId, status: MembershipStatus.ACTIVE }, select: { id: true } });
        const out: OrgContext[] = [];
        for (const m of members) {
            const ctx = await this.authorization.contextFor({ organization_id: organizationId, membership_id: m.id, channel: 'automation' });
            if (ctx.can(key)) out.push(ctx);
        }
        return out;
    }

    /** Same rule as finance-scope.utils scopeFilter, for one row in memory. */
    private inScope(ctx: OrgContext, key: string, row: Scoped) {
        const scope = ctx.scopeOf(key);
        if (!scope) return false;
        if (scope.organization) return true;
        return (!!row.branch_id && scope.branch_ids.includes(row.branch_id)) || (!!row.company_id && scope.customer_ids.includes(row.company_id)) || (!!row.project_id && scope.project_ids.includes(row.project_id));
    }

    private notify(organizationId: string, membershipId: string, input: { event_key: string; title: string; lines: string[]; link: string; category: 'DUE_DATE' | 'REMINDER' | 'GENERAL'; dedupe: string; extra?: Record<string, unknown> }) {
        const shown = input.lines.slice(0, LIST_MAX);
        const more = input.lines.length - shown.length;
        const body = [...shown, ...(more > 0 ? [`… and ${more} more`] : [])].join('\n');
        this.events.publish(systemContext(organizationId), {
            event_key: input.event_key, module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_notice',
            payload: { recipient_membership_ids: [membershipId], notification_category: input.category, notification_title: input.title, notification_body: body, link: input.link, ...input.extra },
            dedupe_key: `${input.dedupe}:${membershipId}`,
        });
    }

    // =============================================================================================
    // Upcoming expense reminders + overdue check (daily)
    // =============================================================================================

    @Cron('0 7 * * *', { name: 'ledger-expense-reminders' })
    async daily() {
        const orgs = await this.prisma.ledgerSettings.findMany({ select: { organization_id: true, upcoming_expense_reminder_days: true, overdue_check_enabled: true } });
        for (const o of orgs) {
            try {
                if (o.upcoming_expense_reminder_days > 0) await this.remindUpcoming(o.organization_id, o.upcoming_expense_reminder_days);
                if (o.overdue_check_enabled) await this.notifyOverdue(o.organization_id);
            } catch (error) {
                this.logger.warn(`ledger reminders failed for ${o.organization_id}: ${(error as Error).message}`);
            }
        }
    }

    /** Unpaid expense records and recurring expenses due exactly `days` from today (one reminder per item). */
    async remindUpcoming(organizationId: string, days: number) {
        const target = addDays(todayUtc(), days);
        const [records, recurring] = await Promise.all([
            this.prisma.ledgerRecord.findMany({
                where: {
                    organization_id: organizationId, type: LedgerRecordType.EXPENSE, status: LedgerRecordStatus.POSTED, deleted_at: null, due_date: target, amount_remaining: { gt: 0 },
                    payment_status: { in: [LedgerPaymentStatus.UNPAID, LedgerPaymentStatus.PARTIALLY_PAID] },
                },
                orderBy: { number: 'asc' },
                select: { number: true, description: true, counterparty_name: true, amount_remaining: true, currency: true, branch_id: true, company_id: true, project_id: true },
            }),
            this.prisma.recurringExpense.findMany({
                where: { organization_id: organizationId, status: RecurringExpenseStatus.ACTIVE, next_occurrence_date: target },
                orderBy: { name: 'asc' },
                select: { name: true, expected_gross_amount: true, currency: true, branch_id: true, company_id: true, project_id: true },
            }),
        ]);
        if (!records.length && !recurring.length) return 0;
        const EXP = recordKey(LedgerRecordType.EXPENSE, 'read');
        const REC = 'finance.recurring_expenses.read';
        const members = new Map<string, OrgContext>();
        for (const c of [...(records.length ? await this.holders(organizationId, EXP) : []), ...(recurring.length ? await this.holders(organizationId, REC) : [])]) members.set(c.membership_id!, c);
        const when = days === 1 ? 'tomorrow' : `in ${days} days`;
        let sent = 0;
        for (const ctx of members.values()) {
            const lines = [
                ...records.filter((r) => this.inScope(ctx, EXP, r)).map((r) => `${r.number} ${r.counterparty_name ?? r.description}: ${money(r.amount_remaining, r.currency)} open`),
                ...recurring.filter((r) => this.inScope(ctx, REC, r)).map((r) => `Recurring: ${r.name}, about ${money(r.expected_gross_amount, r.currency)}`),
            ];
            if (!lines.length) continue;
            this.notify(organizationId, ctx.membership_id!, {
                event_key: 'finance.expenses.upcoming_reminder', category: 'DUE_DATE', link: '/expenses',
                title: `${lines.length} expense${lines.length === 1 ? '' : 's'} due ${when} (${iso(target)})`, lines,
                dedupe: `ledger-upcoming:${organizationId}:${iso(target)}`, extra: { due_date: iso(target), count: lines.length },
            });
            sent++;
        }
        return sent;
    }

    /** Posted income and expense records whose due date was yesterday and that are still open: they became overdue today. */
    async notifyOverdue(organizationId: string) {
        const yesterday = addDays(todayUtc(), -1);
        const records = await this.prisma.ledgerRecord.findMany({
            where: { organization_id: organizationId, status: LedgerRecordStatus.POSTED, deleted_at: null, due_date: yesterday, amount_remaining: { gt: 0 }, payment_status: { notIn: [LedgerPaymentStatus.PAID, LedgerPaymentStatus.CANCELLED, LedgerPaymentStatus.REFUNDED] } },
            orderBy: { number: 'asc' },
            select: { type: true, number: true, description: true, counterparty_name: true, amount_remaining: true, currency: true, branch_id: true, company_id: true, project_id: true },
        });
        if (!records.length) return 0;
        const INC = recordKey(LedgerRecordType.INCOME, 'read');
        const EXP = recordKey(LedgerRecordType.EXPENSE, 'read');
        const members = new Map<string, OrgContext>();
        if (records.some((r) => r.type === LedgerRecordType.INCOME)) for (const c of await this.holders(organizationId, INC)) members.set(c.membership_id!, c);
        if (records.some((r) => r.type === LedgerRecordType.EXPENSE)) for (const c of await this.holders(organizationId, EXP)) members.set(c.membership_id!, c);
        let sent = 0;
        for (const ctx of members.values()) {
            const mine = records.filter((r) => this.inScope(ctx, r.type === LedgerRecordType.INCOME ? INC : EXP, r));
            if (!mine.length) continue;
            const receivable = mine.filter((r) => r.type === LedgerRecordType.INCOME).length;
            const payable = mine.length - receivable;
            const parts = [receivable ? `${receivable} receivable${receivable === 1 ? '' : 's'}` : null, payable ? `${payable} payable${payable === 1 ? '' : 's'}` : null].filter(Boolean).join(' and ');
            this.notify(organizationId, ctx.membership_id!, {
                event_key: 'finance.records.overdue', category: 'DUE_DATE', link: '/expenses/ledger',
                title: `${parts} became overdue`,
                lines: mine.map((r) => `${r.number} ${r.counterparty_name ?? r.description}: ${money(r.amount_remaining, r.currency)} ${r.type === LedgerRecordType.INCOME ? 'to collect' : 'to pay'}`),
                dedupe: `ledger-overdue:${organizationId}:${iso(yesterday)}`, extra: { count: mine.length },
            });
            sent++;
        }
        return sent;
    }

    // =============================================================================================
    // Monthly summary (1st of the month)
    // =============================================================================================

    @Cron('0 6 1 * *', { name: 'ledger-monthly-summary' })
    async monthly() {
        const orgs = await this.prisma.ledgerSettings.findMany({ where: { monthly_summary_enabled: true }, select: { organization_id: true } });
        for (const o of orgs) {
            try {
                await this.sendMonthlySummary(o.organization_id);
            } catch (error) {
                this.logger.warn(`monthly summary failed for ${o.organization_id}: ${(error as Error).message}`);
            }
        }
    }

    /** Last month's figures (accrual basis, reporting currency) to every member with organization-wide P&L access. */
    async sendMonthlySummary(organizationId: string) {
        const today = todayUtc();
        const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
        const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
        const any = await this.prisma.ledgerRecord.count({ where: { organization_id: organizationId, deleted_at: null, status: LedgerRecordStatus.POSTED, transaction_date: { gte: from, lte: to } } });
        if (!any) return 0;
        const d = await this.reports.dashboard(systemContext(organizationId), { from: iso(from), to: iso(to), basis: 'ACCRUAL' });
        const t = d.totals;
        const label = `${MONTHS[from.getUTCMonth()]} ${from.getUTCFullYear()}`;
        const top = d.expenses_by_category.slice(0, 3).map((c) => `${c.name} ${money(c.amount, d.currency)}`).join(', ');
        const lines = [
            `Income ${money(t.total_income, d.currency)} · Expenses ${money(t.total_expenses, d.currency)}`,
            `Net profit ${money(t.net_profit, d.currency)}${t.margin_percent !== null ? ` (${t.margin_percent}% margin)` : ''}`,
            `VAT collected ${money(t.vat_collected, d.currency)} · VAT paid ${money(t.vat_paid, d.currency)} · Net VAT ${money(t.net_vat, d.currency)}`,
            ...(top ? [`Largest expenses: ${top}`] : []),
            `Open receivables ${money(d.receivables.amount, d.currency)} · Open payables ${money(d.payables.amount, d.currency)}`,
        ];
        const KEY = 'finance.profit_loss.read';
        let sent = 0;
        for (const ctx of await this.holders(organizationId, KEY)) {
            if (!ctx.scopeOf(KEY)?.organization) continue;
            this.notify(organizationId, ctx.membership_id!, {
                event_key: 'finance.summary.monthly', category: 'GENERAL', link: `/expenses/pnl?from=${iso(from)}&to=${iso(to)}`,
                title: `Financial summary for ${label}`, lines, dedupe: `ledger-monthly:${organizationId}:${iso(from)}`,
                extra: { period: label, ...t, currency: d.currency },
            });
            sent++;
        }
        if (sent) await this.audit.record(systemContext(organizationId), 'ledger.summary.sent', { resource_type: 'ledger_settings', metadata: { period: label, recipients: sent, sensitive: true } });
        return sent;
    }

    // =============================================================================================
    // AI categorization of new expense records
    // =============================================================================================

    @Cron('*/10 * * * *', { name: 'ledger-ai-categorize' })
    async categorizeTick() {
        const orgs = await this.prisma.ledgerSettings.findMany({ where: { ai_enabled: true, ai_auto_categorize: true }, select: { organization_id: true } });
        for (const o of orgs) {
            try {
                await this.categorize(o.organization_id);
            } catch (error) {
                this.logger.warn(`AI categorization failed for ${o.organization_id}: ${(error as Error).message}`);
            }
        }
    }

    /**
     * Expense records of the last 7 days without a category and without an earlier AI suggestion, in an open period (or
     * none). One model call per batch on the organization's own AI connection (low-cost model). A confident answer sets
     * the category (only if nobody set one meanwhile); every answer is stored in `ai_suggestions.category`.
     */
    async categorize(organizationId: string) {
        const settings = await this.config.settings(organizationId);
        if (!settings.ai_enabled || !settings.ai_auto_categorize) return { categorized: 0, suggested: 0 };
        const records = await this.prisma.ledgerRecord.findMany({
            where: {
                organization_id: organizationId, type: LedgerRecordType.EXPENSE, category_id: null, ai_suggestions: { equals: Prisma.DbNull }, deleted_at: null,
                status: { in: [LedgerRecordStatus.DRAFT, LedgerRecordStatus.PENDING_REVIEW, LedgerRecordStatus.POSTED] },
                created_at: { gte: new Date(Date.now() - 7 * 86_400_000) },
                OR: [{ period_id: null }, { period: { status: FinancialPeriodStatus.OPEN } }],
            },
            orderBy: { created_at: 'asc' },
            take: AI_BATCH,
            select: { id: true, number: true, description: true, counterparty_name: true, reference_number: true, net_amount: true, currency: true, line_items: true, company: { select: { name: true } } },
        });
        if (!records.length) return { categorized: 0, suggested: 0 };
        if (!(await orgAiConfigured(this.prisma, organizationId))) return { categorized: 0, suggested: 0 };
        const cats = await this.prisma.ledgerCategory.findMany({ where: { organization_id: organizationId, kind: LedgerCategoryKind.EXPENSE, archived_at: null }, select: { id: true, name: true, parent_category_id: true } });
        if (!cats.length) return { categorized: 0, suggested: 0 };
        const byId = new Map(cats.map((c) => [c.id, c]));
        const path = (id: string) => {
            const c = byId.get(id)!;
            const parent = c.parent_category_id ? byId.get(c.parent_category_id) : null;
            return parent ? `${parent.name} / ${c.name}` : c.name;
        };

        const lineText = (v: Prisma.JsonValue) => (Array.isArray(v) ? v.map((l) => (l && typeof l === 'object' && 'description' in l ? String((l as { description?: unknown }).description ?? '') : '')).filter(Boolean).slice(0, 8).join('; ') : '');
        const prompt = [
            'Categorize each expense record of a small agency\'s books into one of its expense categories.',
            `Categories (id: name):\n${cats.map((c) => `${c.id}: ${path(c.id)}`).join('\n')}`,
            `Records:\n${records.map((r) => JSON.stringify({ record_id: r.id, description: r.description, supplier: r.company?.name ?? r.counterparty_name ?? null, reference: r.reference_number, net_amount: `${r.net_amount.toString()} ${r.currency}`, lines: lineText(r.line_items) || null })).join('\n')}`,
            'Return one item per record. Prefer the most specific category (a subcategory) that fits. Use null when nothing fits.',
        ].join('\n\n');
        const result = await generateOrgAiObject(this.prisma, organizationId, {
            schema: AiCategorySchema, cheap: true, maxTokens: 4000, prompt,
            track: { feature: 'ledger.categorize' },
            system: 'You are a careful bookkeeper. You only use category ids from the list you are given.',
        });
        if (result.available === false) {
            this.logger.debug(`AI categorization skipped for ${organizationId}: ${result.message}`);
            return { categorized: 0, suggested: 0 };
        }
        const answers = new Map((result.object as z.infer<typeof AiCategorySchema>).items.map((i) => [i.record_id, i]));
        const ctx = systemContext(organizationId);
        const model = `${result.provider}:${result.model}`;
        let categorized = 0;
        for (const r of records) {
            const a = answers.get(r.id);
            const chosen = a?.category_id && byId.has(a.category_id) ? byId.get(a.category_id)! : null;
            const confidence = Math.max(0, Math.min(100, Math.round(a?.confidence ?? 0)));
            const apply = !!chosen && confidence >= AI_APPLY_CONFIDENCE;
            const categoryId = chosen ? chosen.parent_category_id ?? chosen.id : null;
            const subcategoryId = chosen?.parent_category_id ? chosen.id : null;
            const suggestion = { category: { category_id: categoryId, subcategory_id: subcategoryId, path: chosen ? path(chosen.id) : null, confidence, reason: a?.reason?.slice(0, 300) ?? null, applied: apply, model, suggested_at: new Date().toISOString() } };
            const { count } = await this.prisma.ledgerRecord.updateMany({
                where: { id: r.id, category_id: null },
                data: { ai_suggestions: suggestion, ...(apply && { category_id: categoryId, subcategory_id: subcategoryId, category_path_snapshot: path(chosen!.id) }) },
            });
            if (count && apply) {
                categorized++;
                await this.audit.record(ctx, 'ledger.record.ai_categorized', { resource_type: 'ledger_record', resource_id: r.id, metadata: { number: r.number, category: path(chosen!.id), confidence, model } });
            }
        }
        if (categorized) this.events.publish(ctx, { event_key: 'finance.expenses.ai_categorized', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_record', payload: { count: categorized } });
        return { categorized, suggested: records.length };
    }
}
