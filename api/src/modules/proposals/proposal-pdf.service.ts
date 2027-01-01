import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ModuleKey, Prisma, ProposalSectionType, ProposalVersionStatus, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { PdfService } from '@/shared/services/pdf/pdf.service';
import { GeneratedDocumentsService } from '@/modules/files/services/generated-documents.service';
import { PdfBlock, PdfFile } from '@/shared/services/pdf/interfaces/pdf-document.interface';
import { pdfDate, pdfFilename, pdfMoney, pdfNumber } from '@/shared/services/pdf/utils/pdf-format.utils';
import { ProposalsService } from './proposals.service';
import { computeTotals, num } from './utils/proposal.utils';
import { ProposalVariablesService } from './proposal-variables.service';
import { fillTemplateVariables } from '@/shared/utils/templates/template-variables.utils';
import { personName } from './utils/person-name.utils';
import { documentLabels, fillLabel, frequencyLabel, triggerLabel } from '@/shared/i18n/document-labels';


type VersionForPdf = Prisma.ProposalVersionGetPayload<{ include: { sections: true; line_items: true; payment_schedule: true } }>;

/**
 * 03 "Customer Delivery" — the proposal as a branded PDF. Customer-facing content only (internal sections never
 * render). Locked (sent) versions are immutable, so their PDF is generated once, stored in 17 Files
 * (ProposalVersion.pdf_document_id) and streamed from storage afterwards; drafts are rendered on demand.
 */
@Injectable()
export class ProposalPdfService {
    private readonly logger = new Logger(ProposalPdfService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly proposals: ProposalsService,
        private readonly pdf: PdfService,
        private readonly generatedDocuments: GeneratedDocumentsService,
        private readonly variables: ProposalVariablesService,
    ) { }

    private async render(proposalId: string, version: VersionForPdf) {
        const p = await this.prisma.proposal.findUniqueOrThrow({
            where: { id: proposalId },
            include: {
                company: { select: { name: true, legal_name: true } },
                contact: { select: { first_name: true, last_name: true, email: true } },
                owner: { select: { user: { select: { display_name: true, first_name: true, last_name: true, email: true } } } },
            },
        });
        // Sent versions keep the values the customer received; drafts are filled live from the proposal.
        const vars = (version.variables as Record<string, string> | null) ?? (await this.variables.resolve(p.organization_id, p.id, p.valid_until));
        const branding = await this.pdf.branding(p.organization_id);
        const acceptance = await this.prisma.proposalAcceptance.findFirst({ where: { proposal_id: p.id, version_id: version.id, decision: 'ACCEPTED' }, orderBy: { created_at: 'desc' } });
        const selected = acceptance?.selected_optional_item_ids ?? version.line_items.filter((l) => l.is_optional && l.selected_by_customer).map((l) => l.id);
        const totals = computeTotals(version.line_items.map((l) => ({
            quantity: num(l.quantity), unit_price: num(l.unit_price), discount_percent: num(l.discount_percent), discount_amount: num(l.discount_amount), tax_percent: num(l.tax_percent),
            is_recurring: l.is_recurring, billing_frequency: l.billing_frequency, is_optional: l.is_optional, selected_by_customer: l.is_optional ? selected.includes(l.id) : null,
        })));
        const money = (v: unknown) => pdfMoney(v, p.currency);
        // Fixed wording follows the proposal's language, not the sender's UI language.
        const t = documentLabels(p.language);
        const date = (d: Date | string | null | undefined) => pdfDate(d, p.language);

        const pricingTable: PdfBlock[] = version.line_items.length
            ? [{
                kind: 'table',
                columns: [{ label: t.item, width: 46 }, { label: t.qty, width: 9, align: 'right' }, { label: t.unit_price, width: 16, align: 'right' }, { label: t.tax, width: 9, align: 'right' }, { label: t.total, width: 18, align: 'right' }],
                rows: version.line_items.map((l) => [
                    [l.group_name ? `${l.group_name} · ` : '', l.name, l.is_optional ? ` (${selected.includes(l.id) ? t.optional_selected : t.optional.toLowerCase()})` : '', l.is_recurring ? ` · ${frequencyLabel(t, l.billing_frequency)}` : '', l.description ? `\n${l.description}` : ''].join(''),
                    `${pdfNumber(l.quantity, 3)}${l.unit ? ` ${l.unit}` : ''}`,
                    money(l.unit_price),
                    l.tax_percent !== null ? `${pdfNumber(l.tax_percent)}%` : '—',
                    money(l.gross_amount),
                ]),
                totals: [
                    [t.subtotal, money(totals.net_total + totals.discount_total)],
                    ...(totals.discount_total ? [[t.discount, `-${money(totals.discount_total)}`] as [string, string]] : []),
                    [t.tax, money(totals.tax_total)],
                    ...(totals.recurring_monthly ? [[t.recurring_monthly, money(totals.recurring_monthly)] as [string, string]] : []),
                    [t.total, money(totals.gross_total)],
                ],
            }]
            : [];
        const scheduleTable: PdfBlock[] = version.payment_schedule.length
            ? [{
                kind: 'table',
                columns: [{ label: t.payment, width: 34 }, { label: t.when, width: 34 }, { label: t.amount, width: 22, align: 'right' }],
                rows: version.payment_schedule.map((s) => [
                    s.name,
                    [triggerLabel(t, s.trigger), s.milestone_name, s.due_date ? date(s.due_date) : null, s.frequency ? frequencyLabel(t, s.frequency) : null].filter(Boolean).join(' · '),
                    s.amount !== null ? money(s.amount) : s.percentage !== null ? `${pdfNumber(s.percentage)}% (${money((num(s.percentage) / 100) * totals.gross_total)})` : '—',
                ]),
            }]
            : [];

        const blocks: PdfBlock[] = [];
        let pricingPlaced = false;
        let schedulePlaced = false;
        for (const s of version.sections.filter((x) => !x.is_internal).sort((a, b) => a.sort_order - b.sort_order)) {
            if (s.type === ProposalSectionType.COVER) {
                const body = fillTemplateVariables(s.body, vars);
                if (body?.trim()) blocks.push({ kind: 'markdown', text: body.replace(/^#\s+.*$/m, '').trim() });
                continue;
            }
            blocks.push({ kind: 'heading', text: s.title });
            const body = fillTemplateVariables(s.body, vars);
            if (body?.trim()) blocks.push({ kind: 'markdown', text: body });
            if (s.type === ProposalSectionType.PRICING && !pricingPlaced) { blocks.push(...pricingTable); pricingPlaced = true; }
            if (s.type === ProposalSectionType.PAYMENT_SCHEDULE && !schedulePlaced) { blocks.push(...scheduleTable); schedulePlaced = true; }
        }
        if (!pricingPlaced && pricingTable.length) blocks.push({ kind: 'heading', text: t.investment }, ...pricingTable);
        if (!schedulePlaced && scheduleTable.length) blocks.push({ kind: 'heading', text: t.payment_schedule }, ...scheduleTable);
        const terms = fillTemplateVariables(version.payment_terms, vars);
        if (terms?.trim()) blocks.push({ kind: 'heading', text: t.payment_terms, level: 2 }, { kind: 'markdown', text: terms });
        if (acceptance) {
            blocks.push(
                { kind: 'heading', text: t.acceptance, level: 2 },
                { kind: 'key_values', rows: [[t.accepted_by, [acceptance.signer_name, acceptance.signer_title].filter(Boolean).join(', ')], [t.email, acceptance.signer_email], [t.date, date(acceptance.created_at)]] },
            );
        }

        const contact = p.contact ? `${p.contact.first_name} ${p.contact.last_name ?? ''}`.trim() : null;
        const buffer = await this.pdf.render({
            eyebrow: t.proposal,
            title: p.title,
            subtitle: [p.company?.legal_name || p.company?.name, contact].filter(Boolean).length ? fillLabel(t.prepared_for, { name: [p.company?.legal_name || p.company?.name, contact].filter(Boolean).join(' · ') }) : null,
            branding,
            meta: [
                [t.number, `${p.number} · v${version.version_number}`],
                [t.date, date(version.sent_at ?? version.created_at)],
                ...(p.valid_until ? [[t.valid_until, date(p.valid_until)] as [string, string]] : []),
                ...(p.owner?.user ? [[t.prepared_by, personName(p.owner.user)] as [string, string]] : []),
                [t.total, pdfMoney(totals.gross_total, p.currency)],
            ],
            page_label: t.page_of,
            blocks,
            subject: `Proposal ${p.number}`,
            keywords: [p.number, `v${version.version_number}`],
            created_at: version.sent_at ?? version.updated_at,
        });
        return { buffer, filename: pdfFilename(p.number, `v${version.version_number}`), proposal: p };
    }

    private loadVersion(proposalId: string, versionId: string) {
        return this.prisma.proposalVersion.findFirst({
            where: { id: versionId, proposal_id: proposalId },
            include: { sections: { orderBy: { sort_order: 'asc' } }, line_items: { orderBy: { sort_order: 'asc' } }, payment_schedule: { orderBy: { sort_order: 'asc' } } },
        });
    }

    /**
     * PDF of one version (default: current). Locked versions are stored once in 17 Files by the caller (or the proposal
     * owner when the caller cannot create documents) and streamed from storage afterwards.
     */
    async forVersion(ctx: OrgContext | null, organizationId: string, proposalId: string, versionId: string): Promise<PdfFile & { document_id: string | null }> {
        const version = await this.loadVersion(proposalId, versionId);
        if (!version) throw new NotFoundException({ message: 'Version not found', code: 'proposal_version_not_found' });
        if (version.pdf_document_id) {
            try {
                return { ...(await this.generatedDocuments.streamStored(organizationId, version.pdf_document_id)), document_id: version.pdf_document_id };
            } catch {
                // The stored file is gone (deleted in Files): render again below.
            }
        }
        const { buffer, filename, proposal } = await this.render(proposalId, version);
        let documentId: string | null = null;
        if (version.status !== ProposalVersionStatus.DRAFT) {
            try {
                const storeCtx = await this.generatedDocuments.storageContext(ctx, organizationId, proposal.owner_membership_id);
                if (storeCtx) {
                    const doc = await this.generatedDocuments.store(storeCtx, {
                        buffer, filename, title: `Proposal ${proposal.number} v${version.version_number}`,
                        entity_type: RecordEntityType.PROPOSAL, entity_id: proposalId, source_module: ModuleKey.PROPOSALS, role: 'generated_pdf',
                        company_id: proposal.company_id, project_id: proposal.project_id,
                    });
                    documentId = doc.id;
                    await this.prisma.proposalVersion.update({ where: { id: version.id }, data: { pdf_document_id: doc.id } });
                    await this.audit.record(storeCtx, 'proposal.pdf_generated', { resource_type: 'proposal', resource_id: proposalId, metadata: { version_id: version.id, document_id: doc.id } });
                }
            } catch (error) {
                this.logger.warn(`proposal PDF not stored: ${(error as Error).message}`);
            }
        }
        return { ...this.pdf.fromBuffer(buffer, filename), document_id: documentId };
    }

    /** Staff download (scope-checked). */
    async download(ctx: OrgContext, proposalId: string, versionId?: string) {
        const p = await this.proposals.getRecord(ctx, proposalId);
        const vid = versionId ?? p.current_version_id;
        if (!vid) throw new NotFoundException({ message: 'This proposal has no version yet', code: 'proposal_version_not_found' });
        return this.forVersion(ctx, ctx.organization_id, proposalId, vid);
    }
}
