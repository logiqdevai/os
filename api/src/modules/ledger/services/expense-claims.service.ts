import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ExpenseClaimStatus, FinanceApprovalEntityType, LedgerAttachmentKind, LedgerRecordSource, ModuleKey, PayrollEntryKind, PayrollEntryStatus, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { NumberingService } from '@/modules/numbering/numbering.service';
import { FinanceApprovalsService } from '@/modules/finance-approvals/finance-approvals.service';
import { dec, round2, sum, toDateOnly } from '@/shared/utils/money/money.utils';
import { DocumentsService } from '@/modules/files/services/documents.service';
import { LedgerConfigService } from './ledger-config.service';
import { LedgerRecordsService } from './ledger-records.service';
import { ClaimQuery, CreateExpenseClaimDto, UpdateExpenseClaimDto } from '../dto/ledger.schemas';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { IncomingFile } from '@/modules/files/interfaces/documents.interface';
import { todayUtc, isoDate } from '@/shared/utils/dates/date.utils';

const READ_ALL = 'finance.expense_claims.read';
const APPROVE = 'finance.expense_claims.approve';
const CREATE_OWN = 'finance.expense_claims.create_own';

const CLAIM_INCLUDE = {
    lines: { orderBy: { sort_order: 'asc' }, include: { category: { select: { id: true, name: true } }, project: { select: { id: true, name: true } } } },
    payroll_entry: { select: { id: true, status: true, ledger_record_id: true } },
} satisfies Prisma.ExpenseClaimInclude;

const USER_SELECT = { select: USER_SUMMARY_SELECT } as const;
type NamedUser = { display_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined;

/**
 * 09 "Employee Payments & Payroll Expenses" — expense claims. Any member files their own (create_own / read_own); the claim
 * belongs to their membership and is linked to their employee profile (10) when they have one. Finance reads all and
 * approves (finance.expense_claims.approve, never their own). Approving an employee's claim creates the REIMBURSEMENT
 * payroll entry; paying a claim posts the expense record (source PAYROLL) so it shows up in every report.
 */
@Injectable()
export class ExpenseClaimsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly numbering: NumberingService,
        private readonly approvals: FinanceApprovalsService,
        private readonly config: LedgerConfigService,
        private readonly records: LedgerRecordsService,
        private readonly documents: DocumentsService,
    ) { }

    /** The claimant behind a membership: its employee profile (optional) and display name. */
    private async claimant(organizationId: string, membershipId: string) {
        const m = await this.prisma.membership.findFirst({
            where: { id: membershipId, organization_id: organizationId },
            select: { id: true, user: USER_SELECT, employee: { select: { id: true, preferred_name: true, legal_first_name: true, legal_last_name: true } } },
        });
        if (!m) return null;
        const e = m.employee;
        const u = m.user as NamedUser;
        const name = e?.preferred_name || [e?.legal_first_name, e?.legal_last_name].filter(Boolean).join(' ') || u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.email || null;
        return { membership_id: m.id, employee_id: e?.id ?? null, name };
    }

    async findAll(ctx: OrgContext, query: ClaimQuery) {
        const all = ctx.can(READ_ALL) && !query.mine;
        if (!all && !ctx.membership_id) return paginate([], 0, query);
        const where: Prisma.ExpenseClaimWhereInput = {
            organization_id: ctx.organization_id,
            ...(!all && { membership_id: ctx.membership_id! }),
            ...(query.status?.length && { status: { in: query.status } }),
            ...(query.search && { OR: [{ title: { contains: query.search, mode: 'insensitive' } }, { number: { contains: query.search, mode: 'insensitive' } }, { claimant_name_snapshot: { contains: query.search, mode: 'insensitive' } }] }),
        };
        const [items, total] = await Promise.all([
            this.prisma.expenseClaim.findMany({ where, ...skipTake(query), orderBy: orderBy(query, ['created_at', 'submitted_at', 'total_amount', 'number'], 'created_at'), include: { _count: { select: { lines: true } } } }),
            this.prisma.expenseClaim.count({ where }),
        ]);
        return paginate(items, total, query);
    }

    async findOne(ctx: OrgContext, id: string) {
        const claim = await this.prisma.expenseClaim.findFirst({ where: { id, organization_id: ctx.organization_id }, include: CLAIM_INCLUDE });
        if (!claim) throw new NotFoundException({ message: 'Expense claim not found', code: 'expense_claim_not_found' });
        if (!ctx.can(READ_ALL)) {
            if (!ctx.membership_id || ctx.membership_id !== claim.membership_id) throw new NotFoundException({ message: 'Expense claim not found', code: 'expense_claim_not_found' });
        }
        const [approvals, receipts] = await Promise.all([
            this.approvals.history(ctx.organization_id, FinanceApprovalEntityType.EXPENSE_CLAIM, id),
            this.receiptDocuments(ctx.organization_id, claim.lines.map((l) => l.document_id)),
        ]);
        return { ...claim, lines: claim.lines.map((l) => ({ ...l, receipt: l.document_id ? receipts.get(l.document_id) ?? null : null })), approvals };
    }

    /** File name, type and size of receipt Documents (17; id-only reference on the line). */
    private async receiptDocuments(organizationId: string, ids: (string | null)[]) {
        const wanted = [...new Set(ids.filter((x): x is string => !!x))];
        if (!wanted.length) return new Map<string, { id: string; filename: string; mimetype: string; size: number | null }>();
        const docs = await this.prisma.document.findMany({ where: { id: { in: wanted }, organization_id: organizationId, deleted_at: null }, select: { id: true, filename: true, mimetype: true, size: true } });
        return new Map(docs.map((d) => [d.id, { id: d.id, filename: d.filename, mimetype: d.mimetype, size: d.size !== null ? Number(d.size) : null }]));
    }

    // --- Receipts (09 "Employee Payments & Payroll Expenses"; files are 17 Documents) ---------------------------------

    /**
     * Upload a receipt file for one claim line (draft or rejected claims; the claimant or finance). Stored by 17
     * (DocumentsService.upload, RECORD scope on the EXPENSE_CLAIM), authorized by the claim permission, not documents.*.
     * Replaces the line's previous receipt link (the old Document stays in Files).
     */
    async uploadReceipt(ctx: OrgContext, id: string, lineId: string, file: IncomingFile) {
        const claim = await this.findEditable(ctx, id);
        const line = this.lineOf(claim, lineId);
        const doc = (await this.documents.upload(
            ctx,
            file,
            { entity_type: RecordEntityType.EXPENSE_CLAIM, entity_id: claim.id, project_id: line.project_id ?? undefined, title: file?.originalname } as Parameters<DocumentsService['upload']>[2],
            { source_module: ModuleKey.INCOME_EXPENSE, role: 'expense_receipt', authorized_by_module: true },
        )) as { id: string };
        return this.linkReceipt(ctx, claim, line.id, doc.id);
    }

    /** Link an existing Document of the organization as a line's receipt (API / MCP). */
    async setReceipt(ctx: OrgContext, id: string, lineId: string, documentId: string) {
        const claim = await this.findEditable(ctx, id);
        const line = this.lineOf(claim, lineId);
        await this.assertDocuments(ctx, [documentId]);
        return this.linkReceipt(ctx, claim, line.id, documentId);
    }

    async removeReceipt(ctx: OrgContext, id: string, lineId: string) {
        const claim = await this.findEditable(ctx, id);
        const line = this.lineOf(claim, lineId);
        if (!line.document_id) throw new NotFoundException({ message: 'This line has no receipt', code: 'receipt_not_found' });
        await this.prisma.expenseClaimLine.update({ where: { id: line.id }, data: { document_id: null } });
        await this.audit.record(ctx, 'ledger.expense_claim.receipt_removed', { resource_type: 'expense_claim', resource_id: claim.id, metadata: { line_id: line.id, document_id: line.document_id } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.updated', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: claim.id });
        return this.findOne(ctx, claim.id);
    }

    /** Short-lived signed URL of a line's receipt, for whoever may read the claim (claimant or finance). */
    async receiptUrl(ctx: OrgContext, id: string, lineId: string, disposition: 'inline' | 'attachment') {
        const claim = await this.findOne(ctx, id);
        const line = this.lineOf(claim, lineId);
        if (!line.document_id) throw new NotFoundException({ message: 'This line has no receipt', code: 'receipt_not_found' });
        const res = await this.documents.issueRecordDownloadUrl(ctx.organization_id, line.document_id, disposition);
        return { url: res.path, expires_at: res.expires_at, filename: res.filename, mimetype: res.mimetype, size_bytes: res.size_bytes };
    }

    private lineOf<L extends { id: string }>(claim: { lines: L[] }, lineId: string): L {
        const line = claim.lines.find((l) => l.id === lineId);
        if (!line) throw new NotFoundException({ message: 'Claim line not found', code: 'expense_claim_line_not_found' });
        return line;
    }

    private async linkReceipt(ctx: OrgContext, claim: { id: string }, lineId: string, documentId: string) {
        await this.prisma.expenseClaimLine.update({ where: { id: lineId }, data: { document_id: documentId } });
        await this.audit.record(ctx, 'ledger.expense_claim.receipt_attached', { resource_type: 'expense_claim', resource_id: claim.id, metadata: { line_id: lineId, document_id: documentId } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.updated', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: claim.id });
        return this.findOne(ctx, claim.id);
    }

    private async assertDocuments(ctx: OrgContext, ids: string[]) {
        const wanted = [...new Set(ids)];
        if (!wanted.length) return;
        const found = await this.prisma.document.count({ where: { id: { in: wanted }, organization_id: ctx.organization_id, deleted_at: null } });
        if (found !== wanted.length) throw new NotFoundException({ message: 'Receipt document not found', code: 'document_not_found' });
    }

    async create(ctx: OrgContext, dto: CreateExpenseClaimDto) {
        let claimant: NonNullable<Awaited<ReturnType<ExpenseClaimsService['claimant']>>> | null;
        if (dto.membership_id && dto.membership_id !== ctx.membership_id) {
            if (!ctx.can(APPROVE)) throw new ForbiddenException({ message: 'Only finance can file a claim for another member', code: 'permission_denied', permissions: [APPROVE] });
            claimant = await this.claimant(ctx.organization_id, dto.membership_id);
            if (!claimant) throw new NotFoundException({ message: 'Member not found', code: 'membership_not_found' });
        } else {
            if (!ctx.can(CREATE_OWN) && !ctx.can(APPROVE)) throw new ForbiddenException({ message: `You do not have permission to do this (${CREATE_OWN})`, code: 'permission_denied', permissions: [CREATE_OWN] });
            if (!ctx.membership_id) throw new ForbiddenException({ message: 'Only organization members can file their own expense claims', code: 'claim_requires_membership' });
            claimant = await this.claimant(ctx.organization_id, ctx.membership_id);
        }
        await this.assertLineRefs(ctx, dto.lines);
        const currency = dto.currency ?? (await this.config.reportingCurrency(ctx.organization_id));
        const claim = await this.prisma.$transaction(async (tx) => {
            const number = await this.numbering.next(tx, ctx.organization_id, 'expense_claim', { prefix: 'CLM' });
            return tx.expenseClaim.create({
                data: {
                    organization_id: ctx.organization_id, number, membership_id: claimant!.membership_id, employee_id: claimant!.employee_id, claimant_name_snapshot: claimant!.name, title: dto.title, currency, notes: dto.notes ?? null,
                    total_amount: round2(sum(dto.lines.map((l) => l.gross_amount))), vat_total: round2(sum(dto.lines.map((l) => l.vat_amount ?? 0))),
                    lines: { create: dto.lines.map((l, i) => ({ expense_date: toDateOnly(l.expense_date)!, category_id: l.category_id ?? null, project_id: l.project_id ?? null, description: l.description, merchant: l.merchant ?? null, gross_amount: dec(l.gross_amount), vat_amount: dec(l.vat_amount ?? 0), document_id: l.document_id ?? null, sort_order: i })) },
                },
            });
        });
        await this.audit.record(ctx, 'ledger.expense_claim.created', { resource_type: 'expense_claim', resource_id: claim.id, metadata: { number: claim.number, total: claim.total_amount.toString(), membership_id: claim.membership_id, employee_id: claim.employee_id } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.created', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: claim.id, payload: { number: claim.number } });
        if (dto.submit) return this.submit(ctx, claim.id);
        return this.findOne(ctx, claim.id);
    }

    async update(ctx: OrgContext, id: string, dto: UpdateExpenseClaimDto) {
        const before = await this.findEditable(ctx, id);
        if (dto.lines) await this.assertLineRefs(ctx, dto.lines);
        await this.prisma.$transaction(async (tx) => {
            if (dto.lines) {
                await tx.expenseClaimLine.deleteMany({ where: { claim_id: id } });
                await tx.expenseClaimLine.createMany({ data: dto.lines.map((l, i) => ({ claim_id: id, expense_date: toDateOnly(l.expense_date)!, category_id: l.category_id ?? null, project_id: l.project_id ?? null, description: l.description, merchant: l.merchant ?? null, gross_amount: dec(l.gross_amount), vat_amount: dec(l.vat_amount ?? 0), document_id: l.document_id ?? null, sort_order: i })) });
            }
            await tx.expenseClaim.update({
                where: { id },
                data: {
                    ...(dto.title && { title: dto.title }), ...(dto.currency && { currency: dto.currency }), ...(dto.notes !== undefined && { notes: dto.notes }),
                    ...(dto.lines && { total_amount: round2(sum(dto.lines.map((l) => l.gross_amount))), vat_total: round2(sum(dto.lines.map((l) => l.vat_amount ?? 0))) }),
                },
            });
        });
        await this.audit.record(ctx, 'ledger.expense_claim.updated', { resource_type: 'expense_claim', resource_id: id, metadata: { before: { title: before.title, total_amount: before.total_amount.toString() }, after: { title: dto.title, lines: dto.lines?.length } } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.updated', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: id });
        if (dto.submit) return this.submit(ctx, id);
        return this.findOne(ctx, id);
    }

    async submit(ctx: OrgContext, id: string) {
        const claim = await this.findEditable(ctx, id);
        const rule = await this.approvals.matchRule(ctx.organization_id, FinanceApprovalEntityType.EXPENSE_CLAIM, { amount: claim.total_amount, currency: claim.currency });
        await this.prisma.$transaction(async (tx) => {
            await tx.expenseClaim.update({ where: { id }, data: { status: ExpenseClaimStatus.SUBMITTED, submitted_at: new Date(), rejection_reason: null, decided_at: null, decided_by_membership_id: null } });
            await this.approvals.request(ctx, FinanceApprovalEntityType.EXPENSE_CLAIM, id, rule, { amount: claim.total_amount, currency: claim.currency }, tx);
        });
        await this.audit.record(ctx, 'ledger.expense_claim.submitted', { resource_type: 'expense_claim', resource_id: id, metadata: { total: claim.total_amount.toString() } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.submitted', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: id, payload: { number: claim.number, total: claim.total_amount.toString(), employee: claim.claimant_name_snapshot } });
        await this.approvals.notifyOpenStep(ctx, FinanceApprovalEntityType.EXPENSE_CLAIM, id, { label: `Expense claim ${claim.number}: ${claim.title}` });
        return this.findOne(ctx, id);
    }

    async decide(ctx: OrgContext, id: string, approve: boolean, reason?: string | null) {
        const claim = await this.findOne(ctx, id);
        if (claim.status !== ExpenseClaimStatus.SUBMITTED) throw new ConflictException({ message: 'Only submitted claims can be decided', code: 'expense_claim_not_submitted' });
        if (ctx.membership_id && ctx.membership_id === claim.membership_id) throw new ForbiddenException({ message: 'You cannot approve your own expense claim (separation of duties)', code: 'approval_self_not_allowed' });
        const result = await this.approvals.decide(ctx, FinanceApprovalEntityType.EXPENSE_CLAIM, id, { approve, reason, require_distinct: true });
        if (approve && !result.approved) {
            await this.audit.record(ctx, 'ledger.expense_claim.approval_step', { resource_type: 'expense_claim', resource_id: id, metadata: { step: result.step } });
            await this.approvals.notifyOpenStep(ctx, FinanceApprovalEntityType.EXPENSE_CLAIM, id, { label: `Expense claim ${claim.number}: ${claim.title}` });
            return this.findOne(ctx, id);
        }
        await this.prisma.$transaction(async (tx) => {
            if (approve && !claim.employee_id) {
                // Members without an employee profile are reimbursed outside payroll: paying the claim posts the expense directly.
                await tx.expenseClaim.update({ where: { id }, data: { status: ExpenseClaimStatus.APPROVED, decided_at: new Date(), decided_by_membership_id: ctx.membership_id } });
            } else if (approve) {
                const lastDate = claim.lines.reduce((d, l) => (l.expense_date > d ? l.expense_date : d), claim.lines[0]?.expense_date ?? todayUtc());
                const firstDate = claim.lines.reduce((d, l) => (l.expense_date < d ? l.expense_date : d), lastDate);
                const entry = await tx.payrollEntry.create({
                    data: {
                        organization_id: ctx.organization_id, employee_id: claim.employee_id, employee_name_snapshot: claim.claimant_name_snapshot, kind: PayrollEntryKind.REIMBURSEMENT,
                        status: PayrollEntryStatus.APPROVED, currency: claim.currency, base_amount: claim.total_amount, total_amount: claim.total_amount, period_start: firstDate, period_end: lastDate,
                        description: `Expense claim ${claim.number}: ${claim.title}`, created_by_membership_id: ctx.membership_id, approved_by_membership_id: ctx.membership_id, approved_at: new Date(),
                    },
                });
                await tx.expenseClaim.update({ where: { id }, data: { status: ExpenseClaimStatus.APPROVED, decided_at: new Date(), decided_by_membership_id: ctx.membership_id, payroll_entry_id: entry.id } });
            } else {
                await tx.expenseClaim.update({ where: { id }, data: { status: ExpenseClaimStatus.REJECTED, decided_at: new Date(), decided_by_membership_id: ctx.membership_id, rejection_reason: reason ?? null } });
            }
        });
        await this.audit.record(ctx, approve ? 'ledger.expense_claim.approved' : 'ledger.expense_claim.rejected', { resource_type: 'expense_claim', resource_id: id, metadata: { total: claim.total_amount.toString(), reason, sensitive: true } });
        this.events.publish(ctx, { event_key: approve ? 'finance.expense_claim.approved' : 'finance.expense_claim.rejected', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: id, payload: { number: claim.number, reason } });
        return this.findOne(ctx, id);
    }

    /** Pay an approved claim: posts the expense record (source PAYROLL, paid) and closes the payroll entry (employees only). */
    async pay(ctx: OrgContext, id: string, input: { payment_method_id?: string | null; paid_on?: string; reference?: string | null }) {
        const claim = await this.findOne(ctx, id);
        if (claim.status !== ExpenseClaimStatus.APPROVED || (claim.employee_id && !claim.payroll_entry_id)) throw new ConflictException({ message: 'Only approved claims can be paid', code: 'expense_claim_not_approved' });
        const paidOn = input.paid_on ?? isoDate(todayUtc());
        const categories = new Set(claim.lines.map((l) => l.category_id).filter(Boolean));
        const projects = new Set(claim.lines.map((l) => l.project_id).filter(Boolean));
        const fallback = await this.config.categoryByKey(ctx.organization_id, 'expense.employees.reimbursements');
        const gross = dec(claim.total_amount);
        const vat = dec(claim.vat_total);
        const record = await this.records.create(
            ctx,
            {
                type: 'EXPENSE', description: `Expense claim ${claim.number}: ${claim.title} (${claim.claimant_name_snapshot ?? 'member'})`,
                category_id: categories.size === 1 ? ([...categories][0] as string) : fallback?.id ?? null,
                project_id: projects.size === 1 ? ([...projects][0] as string) : null,
                employee_id: claim.employee_id, reference_number: input.reference ?? claim.number, transaction_date: paidOn, payment_date: paidOn, currency: claim.currency,
                net_amount: gross.minus(vat).toString(), vat_amount: vat.toString(), amounts_overridden: true, vat_percent: gross.minus(vat).greaterThan(0) ? vat.dividedBy(gross.minus(vat)).times(100).toDecimalPlaces(2).toString() : '0',
                payment_method_id: input.payment_method_id ?? null, status: 'POSTED', mark_paid: true,
                line_items: claim.lines.map((l) => ({ description: `${isoDate(l.expense_date)} ${l.merchant ? `${l.merchant} — ` : ''}${l.description}`, gross: l.gross_amount.toString(), vat: l.vat_amount.toString() })),
            },
            { source: LedgerRecordSource.PAYROLL, is_manual: false, skipApproval: true },
        );
        // The posted expense keeps the claim's receipts as its supporting documents (09 "Attachments & Documentation").
        const receipts = [...new Set(claim.lines.map((l) => l.document_id).filter((x): x is string => !!x))];
        await this.prisma.$transaction([
            ...(receipts.length
                ? [this.prisma.ledgerAttachment.createMany({ data: receipts.map((document_id) => ({ record_id: record.id, document_id, kind: LedgerAttachmentKind.RECEIPT, title: claim.lines.find((l) => l.document_id === document_id)?.receipt?.filename ?? null, added_by_membership_id: ctx.membership_id })), skipDuplicates: true })]
                : []),
            ...(claim.payroll_entry_id
                ? [this.prisma.payrollEntry.update({ where: { id: claim.payroll_entry_id }, data: { status: PayrollEntryStatus.POSTED, posted_at: new Date(), payment_date: toDateOnly(paidOn), ledger_record_id: record.id, payment_method_id: input.payment_method_id ?? null } })]
                : []),
            this.prisma.expenseClaim.update({ where: { id }, data: { status: ExpenseClaimStatus.PAID, paid_at: new Date() } }),
        ]);
        await this.audit.record(ctx, 'ledger.expense_claim.paid', { resource_type: 'expense_claim', resource_id: id, metadata: { ledger_record_id: record.id, amount: gross.toString(), sensitive: true } });
        this.events.publish(ctx, { event_key: 'finance.expense_claim.paid', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'expense_claim', entity_id: id, payload: { number: claim.number, record_id: record.id } });
        return this.findOne(ctx, id);
    }

    async pendingForApproval(ctx: OrgContext) {
        if (!ctx.can(APPROVE)) return [];
        return this.prisma.expenseClaim.findMany({ where: { organization_id: ctx.organization_id, status: ExpenseClaimStatus.SUBMITTED }, orderBy: { submitted_at: 'asc' }, take: 200, include: { _count: { select: { lines: true } } } });
    }

    private async findEditable(ctx: OrgContext, id: string) {
        const claim = await this.findOne(ctx, id);
        if (claim.status !== ExpenseClaimStatus.DRAFT && claim.status !== ExpenseClaimStatus.REJECTED) throw new ConflictException({ message: 'Only draft or rejected claims can be changed', code: 'expense_claim_locked' });
        if (ctx.membership_id !== claim.membership_id && !ctx.can(APPROVE)) throw new ForbiddenException({ message: 'You can only change your own claims', code: 'permission_denied' });
        return claim;
    }

    private async assertLineRefs(ctx: OrgContext, lines: CreateExpenseClaimDto['lines']) {
        const cats = [...new Set(lines.map((l) => l.category_id).filter((x): x is string => !!x))];
        const projects = [...new Set(lines.map((l) => l.project_id).filter((x): x is string => !!x))];
        if (cats.length && (await this.prisma.ledgerCategory.count({ where: { id: { in: cats }, organization_id: ctx.organization_id, kind: 'EXPENSE' } })) !== cats.length) throw new NotFoundException({ message: 'Expense category not found', code: 'category_not_found' });
        if (projects.length && (await this.prisma.project.count({ where: { id: { in: projects }, organization_id: ctx.organization_id } })) !== projects.length) throw new NotFoundException({ message: 'Project not found', code: 'project_not_found' });
        await this.assertDocuments(ctx, lines.map((l) => l.document_id).filter((x): x is string => !!x));
    }
}
