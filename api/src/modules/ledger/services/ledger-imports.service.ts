import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { Readable } from 'stream';
import { z } from 'zod';
import {
    LedgerAttachmentKind, LedgerCategoryKind, LedgerImportStatus, LedgerInvoiceImport, LedgerRecordSource, LedgerRecordStatus, LedgerRecordType, ModuleKey, Prisma, RecordEntityType,
} from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { dec, isZero, round2, sum } from '@/modules/finance-shared/money.utils';
import { DocumentsService, type IncomingFile } from '@/modules/files/services/documents.service';
import { StorageService } from '@/modules/files/storage/storage.service';
import { generateOrgAiObject, isOrgAiFileType, orgAiConfigured } from '@/integrations/ai/utils/org-ai-structured.utils';
import { LedgerConfigService } from './ledger-config.service';
import { LedgerRecordsService, recordKey } from './ledger-records.service';
import { ApproveImportDto, CreateImportDto, CreateLedgerRecordDto, ImportQuery, MarkDuplicateDto, UpdateImportDto } from '../dto/ledger.schemas';

export const IMPORT_REVIEW = 'finance.invoice_imports.review';

/** Statuses a reviewer can still edit, approve, reject or mark as duplicate. */
const OPEN: LedgerImportStatus[] = [LedgerImportStatus.PENDING_REVIEW, LedgerImportStatus.FAILED, LedgerImportStatus.DUPLICATE];
/** A PROCESSING job older than this is considered lost (API restart) and can be retried. */
const STALE_PROCESSING_MS = 10 * 60 * 1000;
/** Provider input limits: Anthropic accepts images up to 5 MB and requests up to 32 MB. */
const MAX_AI_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AI_PDF_BYTES = 30 * 1024 * 1024;
const MAX_STORED_READ_BYTES = 32 * 1024 * 1024;

const nullableNum = z.number().nullable();
const nullableText = z.string().nullable();
/** What the model returns. Every value is nullable: the model leaves out what the document does not show. */
const ExtractionSchema = z.object({
    document_kind: z.enum(['invoice', 'receipt', 'credit_note', 'other']).describe('What the document is.'),
    supplier_name: nullableText.describe('Seller / issuer of the document.'),
    supplier_vat_number: nullableText.describe('Seller VAT or tax id exactly as printed, including the country prefix.'),
    customer_name: nullableText.describe('Buyer named on the document, if any.'),
    invoice_number: nullableText.describe('Invoice or receipt number.'),
    invoice_date: nullableText.describe('Issue date, YYYY-MM-DD.'),
    due_date: nullableText.describe('Payment due date, YYYY-MM-DD; compute it from the payment terms when only terms are printed.'),
    description: nullableText.describe('Short description of what was bought (max 120 characters), e.g. "Cloud hosting October 2026".'),
    currency: nullableText.describe('ISO 4217 code, e.g. EUR.'),
    net_amount: nullableNum.describe('Total before VAT.'),
    vat_percent: nullableNum.describe('VAT rate in percent when one rate applies to the whole document (0 for reverse charge or exempt).'),
    vat_amount: nullableNum.describe('Total VAT.'),
    gross_amount: nullableNum.describe('Total payable including VAT.'),
    payment_info: z.object({
        iban: nullableText, bank: nullableText, reference: nullableText, terms: nullableText, method: nullableText.describe('e.g. bank transfer, card, cash, direct debit'),
    }).nullable(),
    lines: z.array(z.object({
        description: z.string(),
        quantity: nullableNum,
        unit_price: nullableNum,
        net_amount: nullableNum,
        vat_percent: nullableNum,
        vat_amount: nullableNum,
        gross_amount: nullableNum,
        confidence: nullableNum.describe('0-100'),
    })).describe('Line items as printed (empty when the document has none).'),
    suggested_category_id: nullableText.describe('id of the best matching expense category from the list, or null.'),
    confidence: z.number().describe('Overall confidence 0-100 that the values are read correctly.'),
    field_confidence: z.object({
        supplier_name: nullableNum, invoice_number: nullableNum, invoice_date: nullableNum, due_date: nullableNum, currency: nullableNum,
        net_amount: nullableNum, vat_amount: nullableNum, gross_amount: nullableNum,
    }).describe('Confidence 0-100 per field (null when the field is empty).'),
});
type Extraction = z.infer<typeof ExtractionSchema>;

const SYSTEM = [
    'You read supplier invoices, bills and receipts for the bookkeeping of a business and return their values as JSON.',
    'Copy values exactly as printed; never invent a value the document does not show, use null instead.',
    'Amounts are plain numbers with a dot as decimal separator, without currency symbols or thousands separators.',
    'Dates are YYYY-MM-DD. When the day/month order is ambiguous, use the country of the supplier to decide.',
    'If net, VAT and gross are all printed, they must satisfy net + VAT = gross; re-read the document if they do not.',
    'Confidence values are 0-100 and honest: lower them for blurry, handwritten or partly cut-off values.',
].join('\n');

const IMPORT_INCLUDE = {
    lines: { orderBy: { sort_order: 'asc' } },
    matched_company: { select: { id: true, name: true } },
    suggested_category: { select: { id: true, name: true, parent_category_id: true } },
    ledger_record: { select: { id: true, number: true, status: true } },
    duplicate_of_record: { select: { id: true, number: true, description: true, gross_amount: true, currency: true } },
    duplicate_of_import: { select: { id: true, file_name: true, status: true } },
    uploaded_by: { select: { id: true, user: { select: USER_SUMMARY_SELECT } } },
    reviewed_by: { select: { id: true, user: { select: USER_SUMMARY_SELECT } } },
} satisfies Prisma.LedgerInvoiceImportInclude;

const LIST_INCLUDE = {
    matched_company: { select: { id: true, name: true } },
    ledger_record: { select: { id: true, number: true } },
    duplicate_of_record: { select: { id: true, number: true } },
    uploaded_by: { select: { id: true, user: { select: USER_SUMMARY_SELECT } } },
} satisfies Prisma.LedgerInvoiceImportInclude;

const isoDate = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !Number.isNaN(Date.parse(v.trim())) ? v.trim() : null);
const toDate = (v: string | null | undefined) => (v ? new Date(`${v.slice(0, 10)}T00:00:00.000Z`) : null);
const pct = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.max(0, Math.min(100, Math.round(v * 100) / 100)));
const amount = (v: number | string | null | undefined) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : round2(v));
const clean = (v: string | null | undefined, max: number) => (v && v.trim() ? v.trim().slice(0, max) : null);
const vatKey = (v: string | null | undefined) => (v ? v.replace(/[\s.\-]/g, '').toUpperCase() : null);

async function readStream(stream: Readable, max: number) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of stream) {
        const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        size += b.length;
        if (size > max) throw new Error('The file is too large to read');
        chunks.push(b);
    }
    return Buffer.concat(chunks);
}

/**
 * 09 "Invoice Upload & Automatic Processing" — supplier invoices and receipts read by the organization's own AI key
 * (BYOK OpenAI / Anthropic, 01 §157) and verified by a person before a ledger record is created.
 * Flow: upload (file stored by 17 as a Document on the LEDGER_INVOICE_IMPORT) → UPLOADED → PROCESSING (AI reads the
 * PDF / image in the background) → PENDING_REVIEW, or FAILED (no AI, unreadable file: values are typed by hand), or
 * DUPLICATE (same file again) → approve = create the LedgerRecord (source SUPPLIER_INVOICE_IMPORT) with the original
 * file attached (is_original) → APPROVED; or REJECTED. Every step is audited.
 */
@Injectable()
export class LedgerImportsService {
    private readonly logger = new Logger(LedgerImportsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly documents: DocumentsService,
        private readonly storage: StorageService,
        private readonly config: LedgerConfigService,
        private readonly records: LedgerRecordsService,
    ) { }

    // --- Reads ------------------------------------------------------------------------------------------------

    async findAll(ctx: OrgContext, query: ImportQuery) {
        const where: Prisma.LedgerInvoiceImportWhereInput = {
            organization_id: ctx.organization_id,
            ...(query.status?.length && { status: { in: query.status } }),
            ...(query.record_type && { record_type: query.record_type }),
            ...(query.search && {
                OR: [
                    { file_name: { contains: query.search, mode: 'insensitive' } },
                    { supplier_name: { contains: query.search, mode: 'insensitive' } },
                    { invoice_number: { contains: query.search, mode: 'insensitive' } },
                ],
            }),
        };
        const [items, total, counts] = await Promise.all([
            this.prisma.ledgerInvoiceImport.findMany({ where, ...skipTake(query), orderBy: [orderBy(query, ['created_at', 'invoice_date', 'gross_amount', 'status'], 'created_at'), { created_at: 'desc' }], include: LIST_INCLUDE, omit: { extraction_raw: true } }),
            this.prisma.ledgerInvoiceImport.count({ where }),
            this.prisma.ledgerInvoiceImport.groupBy({ by: ['status'], where: { organization_id: ctx.organization_id }, _count: { _all: true } }),
        ]);
        return {
            ...paginate(items, total, query),
            counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<LedgerImportStatus, number>>,
            ai: await this.aiStatus(ctx.organization_id),
        };
    }

    async findOne(ctx: OrgContext, id: string) {
        const row = await this.prisma.ledgerInvoiceImport.findFirst({ where: { id, organization_id: ctx.organization_id }, include: IMPORT_INCLUDE });
        if (!row) throw new NotFoundException({ message: 'Invoice import not found', code: 'invoice_import_not_found' });
        const doc = await this.prisma.document.findFirst({ where: { id: row.document_id, organization_id: ctx.organization_id, deleted_at: null }, select: { id: true, filename: true, mimetype: true, size: true } });
        return {
            ...row,
            document: doc ? { id: doc.id, filename: doc.filename, mimetype: doc.mimetype, size: doc.size !== null ? Number(doc.size) : null } : null,
            ai: await this.aiStatus(ctx.organization_id),
        };
    }

    /** Whether AI reading can run: the ledger's AI switch and an ACTIVE AI connection (no key is decrypted). */
    private async aiStatus(organizationId: string) {
        const settings = await this.config.settings(organizationId);
        return { enabled: settings.ai_enabled, configured: await orgAiConfigured(this.prisma, organizationId) };
    }

    /** Short-lived signed URL of the uploaded file (inline for the review preview, attachment for downloads). */
    async fileUrl(ctx: OrgContext, id: string, disposition: 'inline' | 'attachment') {
        const row = await this.get(ctx, id);
        const res = await this.documents.issueRecordDownloadUrl(ctx.organization_id, row.document_id, disposition);
        return { url: res.path, expires_at: res.expires_at, filename: res.filename, mimetype: res.mimetype, size_bytes: res.size_bytes };
    }

    private async get(ctx: OrgContext, id: string) {
        const row = await this.prisma.ledgerInvoiceImport.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!row) throw new NotFoundException({ message: 'Invoice import not found', code: 'invoice_import_not_found' });
        return row;
    }

    private async getOpen(ctx: OrgContext, id: string) {
        const row = await this.get(ctx, id);
        if (!OPEN.includes(row.status)) {
            const reason = row.status === LedgerImportStatus.APPROVED ? 'is already approved' : row.status === LedgerImportStatus.REJECTED ? 'was rejected' : 'is still being read';
            throw new ConflictException({ message: `This import ${reason}`, code: 'invoice_import_not_open' });
        }
        return row;
    }

    // --- Upload & extraction ----------------------------------------------------------------------------------

    /**
     * Upload a supplier invoice / receipt (multipart "file") or reuse a file already in Files (`document_id`). The file is
     * stored by 17 as a RECORD-scope Document on the import; the same file uploaded again is flagged DUPLICATE without
     * spending AI tokens. Extraction runs in the background; poll `GET /ledger/imports/:id`.
     */
    async create(ctx: OrgContext, file: IncomingFile | undefined, dto: CreateImportDto) {
        const recordType = dto.record_type ?? LedgerRecordType.EXPENSE;
        const id = randomUUID();
        let documentId: string;
        let fileName: string;
        let buffer: Buffer | null = null;
        let mimetype: string;
        if (file?.buffer) {
            const doc = (await this.documents.upload(
                ctx,
                file,
                { entity_type: RecordEntityType.LEDGER_INVOICE_IMPORT, entity_id: id, title: file.originalname } as Parameters<DocumentsService['upload']>[2],
                { source_module: ModuleKey.INCOME_EXPENSE, role: 'invoice_import', authorized_by_module: true },
            )) as { id: string };
            documentId = doc.id;
            fileName = file.originalname || 'file';
            buffer = file.buffer;
            mimetype = file.mimetype || 'application/octet-stream';
        } else if (dto.document_id) {
            // An existing file: the caller must be able to read it in Files.
            const doc = await this.documents.getAccessible(ctx, dto.document_id);
            documentId = doc.id;
            fileName = doc.filename;
            mimetype = doc.mimetype;
        } else {
            throw new BadRequestException({ message: 'Upload a file (multipart field "file") or pass document_id', code: 'file_required' });
        }
        const hash = buffer ? createHash('sha256').update(buffer).digest('hex') : await this.documentHash(ctx.organization_id, documentId);
        const settings = await this.config.settings(ctx.organization_id);
        const sameFile = settings.duplicate_detection_enabled && hash
            ? await this.prisma.ledgerInvoiceImport.findFirst({ where: { organization_id: ctx.organization_id, file_hash: hash, status: { notIn: [LedgerImportStatus.REJECTED, LedgerImportStatus.FAILED] } }, orderBy: { created_at: 'asc' } })
            : null;
        const row = await this.prisma.ledgerInvoiceImport.create({
            data: {
                id,
                organization_id: ctx.organization_id,
                document_id: documentId,
                file_name: fileName,
                file_hash: hash,
                record_type: recordType,
                uploaded_by_membership_id: ctx.membership_id,
                status: sameFile ? LedgerImportStatus.DUPLICATE : LedgerImportStatus.UPLOADED,
                duplicate_of_import_id: sameFile?.id ?? null,
                duplicate_of_record_id: sameFile?.ledger_record_id ?? null,
            },
        });
        await this.audit.record(ctx, 'ledger.import.uploaded', { resource_type: 'ledger_invoice_import', resource_id: row.id, metadata: { file_name: fileName, document_id: documentId, record_type: recordType } });
        this.events.publish(ctx, { event_key: 'finance.invoice_import.uploaded', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_invoice_import', entity_id: row.id, payload: { file_name: fileName } });
        if (sameFile) {
            await this.audit.record(ctx, 'ledger.import.duplicate_detected', { resource_type: 'ledger_invoice_import', resource_id: row.id, metadata: { duplicate_of_import_id: sameFile.id, duplicate_of_record_id: sameFile.ledger_record_id, reason: 'same_file' } });
        } else {
            this.startExtraction(ctx, row, buffer ? { buffer, mimetype } : null);
        }
        return this.findOne(ctx, row.id);
    }

    /** Read the file again with AI (FAILED, DUPLICATE, UPLOADED, a lost PROCESSING job, or a review the user wants redone). */
    async retry(ctx: OrgContext, id: string) {
        const row = await this.get(ctx, id);
        const stale = row.status === LedgerImportStatus.PROCESSING && (!row.processing_started_at || Date.now() - row.processing_started_at.getTime() > STALE_PROCESSING_MS);
        if (row.status === LedgerImportStatus.APPROVED || row.status === LedgerImportStatus.REJECTED || (row.status === LedgerImportStatus.PROCESSING && !stale)) {
            throw new ConflictException({ message: row.status === LedgerImportStatus.PROCESSING ? 'This file is being read right now' : 'Approved or rejected imports cannot be read again', code: 'invoice_import_not_open' });
        }
        await this.prisma.ledgerInvoiceImport.update({ where: { id }, data: { status: LedgerImportStatus.UPLOADED, error: null } });
        await this.audit.record(ctx, 'ledger.import.retried', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { previous_status: row.status } });
        this.startExtraction(ctx, row, null);
        return this.findOne(ctx, id);
    }

    /** SHA-256 of a stored Document's current version (for files picked from Files). */
    private async documentHash(organizationId: string, documentId: string) {
        const doc = await this.prisma.document.findFirst({ where: { id: documentId, organization_id: organizationId }, select: { current_version: { select: { checksum_sha256: true } } } });
        return doc?.current_version?.checksum_sha256 ?? null;
    }

    /** Fire-and-forget: the HTTP request returns at once; the UI polls while the status is UPLOADED / PROCESSING. */
    private startExtraction(ctx: OrgContext, row: LedgerInvoiceImport, file: { buffer: Buffer; mimetype: string } | null) {
        void this.extract(ctx, row, file).catch(async (error: unknown) => {
            this.logger.error(`Invoice import ${row.id} extraction crashed: ${(error as Error)?.message}`);
            await this.fail(ctx, row.id, 'Something went wrong while reading the file. Retry, or enter the values by hand.', null).catch(() => undefined);
        });
    }

    private async fail(ctx: OrgContext, id: string, message: string, provider: string | null) {
        await this.prisma.ledgerInvoiceImport.update({ where: { id }, data: { status: LedgerImportStatus.FAILED, error: message.slice(0, 1000), extraction_provider: provider, processed_at: new Date() } });
        await this.audit.record(ctx, 'ledger.import.extraction_failed', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { error: message.slice(0, 300) } });
        this.events.publish(ctx, { event_key: 'finance.invoice_import.failed', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_invoice_import', entity_id: id });
    }

    private async loadFile(organizationId: string, documentId: string) {
        const doc = await this.prisma.document.findFirst({ where: { id: documentId, organization_id: organizationId, deleted_at: null }, select: { current_version: { select: { storage_key: true, mimetype: true, status: true } } } });
        const v = doc?.current_version;
        if (!v || v.status !== 'AVAILABLE') return null;
        return { buffer: await readStream(await this.storage.getStream(v.storage_key), MAX_STORED_READ_BYTES), mimetype: v.mimetype };
    }

    private async extract(ctx: OrgContext, row: LedgerInvoiceImport, given: { buffer: Buffer; mimetype: string } | null) {
        const org = ctx.organization_id;
        const settings = await this.config.settings(org);
        if (!settings.ai_enabled) return this.fail(ctx, row.id, 'AI reading is turned off in Income & expenses settings. Enter the values by hand.', null);
        if (!(await orgAiConfigured(this.prisma, org))) return this.fail(ctx, row.id, 'No AI provider is connected. Connect your OpenAI or Anthropic key in Admin → Integrations, or enter the values by hand.', null);

        const file = given ?? (await this.loadFile(org, row.document_id));
        if (!file) return this.fail(ctx, row.id, 'The file is not available (still being scanned, quarantined or deleted).', null);
        const mediaType = (file.mimetype || '').toLowerCase().replace('image/jpg', 'image/jpeg');
        if (!isOrgAiFileType(mediaType)) return this.fail(ctx, row.id, 'AI can read PDF, PNG, JPEG, GIF and WebP files. Enter the values by hand, or upload the receipt as a PDF or JPEG.', null);
        if (mediaType === 'application/pdf' ? file.buffer.length > MAX_AI_PDF_BYTES : file.buffer.length > MAX_AI_IMAGE_BYTES) {
            return this.fail(ctx, row.id, `The file is too large for AI reading (max ${mediaType === 'application/pdf' ? '30' : '5'} MB). Enter the values by hand or upload a smaller scan.`, null);
        }

        await this.prisma.ledgerInvoiceImport.update({ where: { id: row.id }, data: { status: LedgerImportStatus.PROCESSING, processing_started_at: new Date(), error: null } });
        const [categories, reportingCurrency] = await Promise.all([
            this.prisma.ledgerCategory.findMany({ where: { organization_id: org, kind: row.record_type === LedgerRecordType.INCOME ? LedgerCategoryKind.INCOME : LedgerCategoryKind.EXPENSE, archived_at: null }, select: { id: true, name: true, parent_category_id: true }, take: 200 }),
            this.config.reportingCurrency(org),
        ]);
        const names = new Map(categories.map((c) => [c.id, c.name]));
        const categoryList = categories.map((c) => `${c.id}: ${c.parent_category_id ? `${names.get(c.parent_category_id) ?? ''} / ` : ''}${c.name}`).join('\n');
        const prompt = [
            `Read the attached ${row.record_type === LedgerRecordType.INCOME ? 'income document' : 'supplier invoice or receipt'} (file "${row.file_name ?? 'document'}") and return its values.`,
            `The business keeps its books in ${reportingCurrency}; report the currency printed on the document.`,
            `Today is ${new Date().toISOString().slice(0, 10)}.`,
            categoryList ? `Pick suggested_category_id from these ${row.record_type === LedgerRecordType.INCOME ? 'income' : 'expense'} categories (id: name), or null if none fits:\n${categoryList}` : 'There are no categories; return null for suggested_category_id.',
        ].join('\n\n');

        const result = await generateOrgAiObject(this.prisma, org, { schema: ExtractionSchema, system: SYSTEM, prompt, maxTokens: 6000, files: [{ data: file.buffer, mediaType, filename: row.file_name ?? undefined }], track: { feature: 'ledger.invoice_extract', ctx, record: { type: 'invoice_import', id: row.id } } });
        if (result.available === false) return this.fail(ctx, row.id, result.message, null);
        const provider = `${result.provider}:${result.model}`;
        const x = result.object as Extraction;
        await this.applyExtraction(ctx, row, x, provider, names);
        await this.audit.record(ctx, 'ledger.import.extracted', {
            resource_type: 'ledger_invoice_import', resource_id: row.id,
            metadata: { provider, confidence: pct(x.confidence), tokens: { in: result.input_tokens, out: result.output_tokens }, cost_usd: result.cost, latency_ms: result.latency_ms },
        });
    }

    /** Store the extraction, match the supplier, apply its defaults and look for the same invoice already booked. */
    private async applyExtraction(ctx: OrgContext, row: LedgerInvoiceImport, x: Extraction, provider: string, categories: Map<string, string>) {
        const org = ctx.organization_id;
        const settings = await this.config.settings(org);
        const supplierName = clean(x.supplier_name, 200);
        const vatNumber = clean(x.supplier_vat_number, 64);
        const company = row.record_type === LedgerRecordType.EXPENSE ? await this.matchCompany(org, supplierName, vatNumber) : null;
        let categoryId = x.suggested_category_id && categories.has(x.suggested_category_id) ? x.suggested_category_id : null;
        if (company?.default_category_id && settings.auto_categorize_suppliers) categoryId = company.default_category_id;
        const invoiceNumber = clean(x.invoice_number, 120);
        const gross = amount(x.gross_amount);
        const lines = (x.lines ?? []).filter((l) => l.description?.trim()).slice(0, 200);
        const fc = Object.fromEntries(Object.entries(x.field_confidence ?? {}).map(([k, v]) => [k, pct(v)]).filter(([, v]) => v !== null));
        const pi = x.payment_info;
        const paymentInfo = pi && Object.values(pi).some((v) => v && String(v).trim())
            ? Object.fromEntries(Object.entries(pi).map(([k, v]) => [k, clean(v, 200)]))
            : null;

        const duplicate = settings.duplicate_detection_enabled ? await this.findSameInvoice(org, row.id, { supplier: supplierName, vat: vatNumber, companyId: company?.id ?? null, invoiceNumber, gross }) : null;
        await this.prisma.$transaction(async (tx) => {
            await tx.ledgerInvoiceImportLine.deleteMany({ where: { import_id: row.id } });
            await tx.ledgerInvoiceImport.update({
                where: { id: row.id },
                data: {
                    status: duplicate ? LedgerImportStatus.DUPLICATE : LedgerImportStatus.PENDING_REVIEW,
                    extraction_raw: x as unknown as Prisma.InputJsonValue,
                    extraction_provider: provider,
                    confidence: pct(x.confidence),
                    field_confidence: fc as Prisma.InputJsonValue,
                    supplier_name: supplierName,
                    supplier_vat_number: vatNumber,
                    customer_name: clean(x.customer_name, 200),
                    matched_company_id: company?.id ?? null,
                    suggested_category_id: categoryId,
                    invoice_number: invoiceNumber,
                    invoice_date: toDate(isoDate(x.invoice_date)),
                    due_date: toDate(isoDate(x.due_date)),
                    description: clean(x.description, 500),
                    currency: x.currency && /^[A-Za-z]{3}$/.test(x.currency.trim()) ? x.currency.trim().toUpperCase() : null,
                    net_amount: amount(x.net_amount),
                    vat_percent: pct(x.vat_percent),
                    vat_amount: amount(x.vat_amount),
                    gross_amount: gross,
                    payment_info: paymentInfo === null ? Prisma.DbNull : (paymentInfo as Prisma.InputJsonValue),
                    duplicate_of_record_id: duplicate?.record_id ?? null,
                    duplicate_of_import_id: duplicate?.import_id ?? null,
                    error: null,
                    processed_at: new Date(),
                },
            });
            if (lines.length) {
                await tx.ledgerInvoiceImportLine.createMany({
                    data: lines.map((l, i) => ({
                        import_id: row.id, description: l.description.trim().slice(0, 500), quantity: dec(l.quantity ?? 1), unit_price: round2(l.unit_price ?? l.net_amount ?? 0),
                        net_amount: round2(l.net_amount ?? (l.quantity ?? 1) * (l.unit_price ?? 0)), vat_percent: pct(l.vat_percent), vat_amount: round2(l.vat_amount ?? 0),
                        gross_amount: round2(l.gross_amount ?? dec(l.net_amount ?? 0).plus(l.vat_amount ?? 0)), confidence: pct(l.confidence), sort_order: i,
                    })),
                });
            }
        });
        if (duplicate) {
            await this.audit.record(ctx, 'ledger.import.duplicate_detected', { resource_type: 'ledger_invoice_import', resource_id: row.id, metadata: { duplicate_of_record_id: duplicate.record_id, duplicate_of_import_id: duplicate.import_id, reason: 'same_invoice' } });
        }
        this.events.publish(ctx, { event_key: 'finance.invoice_import.extracted', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_invoice_import', entity_id: row.id, payload: { supplier: supplierName, invoice_number: invoiceNumber, duplicate: !!duplicate } });
    }

    /** CRM supplier by VAT number (supplier profile or company), alias on a supplier profile, then exact name. */
    private async matchCompany(organizationId: string, name: string | null, vat: string | null) {
        const select = { id: true, ledger_supplier_profile: { select: { default_category_id: true } } } as const;
        const base = { organization_id: organizationId, archived_at: null } satisfies Prisma.CrmCompanyWhereInput;
        const found = async (where: Prisma.CrmCompanyWhereInput) => this.prisma.crmCompany.findFirst({ where: { ...base, ...where }, select });
        const key = vatKey(vat);
        const hit =
            (key ? await found({ OR: [{ vat_number: { equals: vat!, mode: 'insensitive' } }, { vat_number: { equals: key, mode: 'insensitive' } }, { ledger_supplier_profile: { OR: [{ vat_number: { equals: key, mode: 'insensitive' } }, { matching_aliases: { has: key } }] } }] }) : null) ??
            (name ? await found({ ledger_supplier_profile: { matching_aliases: { has: name } } }) : null) ??
            (name ? await found({ OR: [{ name: { equals: name, mode: 'insensitive' } }, { legal_name: { equals: name, mode: 'insensitive' } }] }) : null);
        return hit ? { id: hit.id, default_category_id: hit.ledger_supplier_profile?.default_category_id ?? null } : null;
    }

    /** The same invoice already booked (supplier + invoice number + gross) or already imported and still open. */
    private async findSameInvoice(organizationId: string, importId: string, v: { supplier: string | null; vat: string | null; companyId: string | null; invoiceNumber: string | null; gross: Prisma.Decimal | null }) {
        if (!v.invoiceNumber) return null;
        const supplierRecord: Prisma.LedgerRecordWhereInput[] = [
            ...(v.companyId ? [{ company_id: v.companyId }] : []),
            ...(v.supplier ? [{ counterparty_name: { equals: v.supplier, mode: 'insensitive' as const } }] : []),
        ];
        const record = supplierRecord.length
            ? await this.prisma.ledgerRecord.findFirst({
                where: {
                    organization_id: organizationId, deleted_at: null, status: { not: LedgerRecordStatus.VOIDED }, reference_number: { equals: v.invoiceNumber, mode: 'insensitive' },
                    ...(v.gross && { gross_amount: v.gross }), OR: supplierRecord,
                },
                select: { id: true },
            })
            : null;
        if (record) return { record_id: record.id, import_id: null };
        const supplierImport: Prisma.LedgerInvoiceImportWhereInput[] = [
            ...(v.vat ? [{ supplier_vat_number: { equals: v.vat, mode: 'insensitive' as const } }] : []),
            ...(v.supplier ? [{ supplier_name: { equals: v.supplier, mode: 'insensitive' as const } }] : []),
        ];
        if (!supplierImport.length) return null;
        const other = await this.prisma.ledgerInvoiceImport.findFirst({
            where: {
                organization_id: organizationId, id: { not: importId }, invoice_number: { equals: v.invoiceNumber, mode: 'insensitive' },
                status: { in: [LedgerImportStatus.PENDING_REVIEW, LedgerImportStatus.APPROVED] }, OR: supplierImport,
            },
            select: { id: true, ledger_record_id: true },
        });
        return other ? { record_id: other.ledger_record_id, import_id: other.id } : null;
    }

    // --- Review -----------------------------------------------------------------------------------------------

    /** Reviewer edits of the extracted values (`lines` replaces every line). */
    async update(ctx: OrgContext, id: string, dto: UpdateImportDto) {
        const before = await this.getOpen(ctx, id);
        await this.saveEdits(ctx, before, dto);
        await this.audit.record(ctx, 'ledger.import.edited', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { fields: Object.keys(dto).filter((k) => k !== 'lines'), lines: dto.lines?.length } });
        return this.findOne(ctx, id);
    }

    private async saveEdits(ctx: OrgContext, before: LedgerInvoiceImport, dto: UpdateImportDto) {
        const org = ctx.organization_id;
        if (dto.matched_company_id) {
            const c = await this.prisma.crmCompany.findFirst({ where: { id: dto.matched_company_id, organization_id: org }, select: { id: true } });
            if (!c) throw new NotFoundException({ message: 'Supplier not found', code: 'company_not_found' });
        }
        if (dto.suggested_category_id) {
            const c = await this.prisma.ledgerCategory.findFirst({ where: { id: dto.suggested_category_id, organization_id: org }, select: { id: true } });
            if (!c) throw new NotFoundException({ message: 'Category not found', code: 'category_not_found' });
        }
        const opt = <T>(v: T | undefined, map: (x: NonNullable<T>) => unknown = (x) => x) => (v === undefined ? undefined : v === null ? null : map(v as NonNullable<T>));
        const data: Prisma.LedgerInvoiceImportUncheckedUpdateInput = {
            record_type: dto.record_type,
            supplier_name: opt(dto.supplier_name) as string | null | undefined,
            supplier_vat_number: opt(dto.supplier_vat_number) as string | null | undefined,
            customer_name: opt(dto.customer_name) as string | null | undefined,
            matched_company_id: dto.matched_company_id,
            suggested_category_id: dto.suggested_category_id,
            invoice_number: opt(dto.invoice_number) as string | null | undefined,
            invoice_date: opt(dto.invoice_date, (v) => toDate(v)) as Date | null | undefined,
            due_date: opt(dto.due_date, (v) => toDate(v)) as Date | null | undefined,
            description: opt(dto.description) as string | null | undefined,
            currency: opt(dto.currency) as string | null | undefined,
            net_amount: opt(dto.net_amount, (v) => round2(v)) as Prisma.Decimal | null | undefined,
            vat_percent: opt(dto.vat_percent, (v) => dec(v)) as Prisma.Decimal | null | undefined,
            vat_amount: opt(dto.vat_amount, (v) => round2(v)) as Prisma.Decimal | null | undefined,
            gross_amount: opt(dto.gross_amount, (v) => round2(v)) as Prisma.Decimal | null | undefined,
            payment_info: dto.payment_info === undefined ? undefined : dto.payment_info === null ? Prisma.DbNull : (dto.payment_info as Prisma.InputJsonValue),
            review_notes: opt(dto.review_notes) as string | null | undefined,
        };
        await this.prisma.$transaction(async (tx) => {
            await tx.ledgerInvoiceImport.update({ where: { id: before.id }, data });
            if (dto.lines) {
                await tx.ledgerInvoiceImportLine.deleteMany({ where: { import_id: before.id } });
                if (dto.lines.length) {
                    await tx.ledgerInvoiceImportLine.createMany({
                        data: dto.lines.map((l, i) => {
                            const qty = dec(l.quantity ?? 1);
                            const net = l.net_amount !== undefined ? round2(l.net_amount) : round2(qty.times(dec(l.unit_price ?? 0)));
                            const vat = l.vat_amount !== undefined ? round2(l.vat_amount) : l.vat_percent ? round2(net.times(dec(l.vat_percent)).dividedBy(100)) : dec(0);
                            return {
                                import_id: before.id, description: l.description, quantity: qty, unit_price: round2(l.unit_price ?? net), net_amount: net,
                                vat_percent: l.vat_percent === undefined || l.vat_percent === null ? null : dec(l.vat_percent), vat_amount: vat,
                                gross_amount: l.gross_amount !== undefined ? round2(l.gross_amount) : net.plus(vat), sort_order: i,
                            };
                        }),
                    });
                }
            }
        });
    }

    /**
     * Approve: create the income / expense record from the reviewed values (source SUPPLIER_INVOICE_IMPORT, not manual),
     * attach the original file (is_original) and remember the supplier mapping. The record follows the normal approval
     * policy (threshold / rules → PENDING_REVIEW). Needs finance.expenses.create (EXPENSE) or finance.income.create (INCOME).
     */
    async approve(ctx: OrgContext, id: string, dto: ApproveImportDto) {
        const before = await this.getOpen(ctx, id);
        const type = dto.record_type ?? before.record_type;
        const key = recordKey(type, 'create');
        if (!ctx.can(key)) throw new ForbiddenException({ message: `You do not have permission to do this (${key})`, code: 'permission_denied', permissions: [key] });
        await this.saveEdits(ctx, before, dto);
        const imp = await this.prisma.ledgerInvoiceImport.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { sort_order: 'asc' } } } });

        if (imp.duplicate_of_record_id && !dto.allow_duplicate) {
            throw new ConflictException({ message: 'This invoice looks like one that is already booked. Confirm to create the record anyway, or mark it as a duplicate.', code: 'invoice_import_duplicate', duplicate_of_record_id: imp.duplicate_of_record_id });
        }
        if (!imp.invoice_date) throw new BadRequestException({ message: 'Enter the invoice date', code: 'invoice_import_date_required', field: 'invoice_date' });
        if (imp.net_amount === null && imp.gross_amount === null) throw new BadRequestException({ message: 'Enter the net or gross amount', code: 'invoice_import_amount_required', field: 'gross_amount' });
        if (imp.net_amount !== null && imp.vat_amount !== null && imp.gross_amount !== null) {
            const diff = dec(imp.net_amount).plus(imp.vat_amount).minus(imp.gross_amount);
            if (!isZero(diff)) throw new BadRequestException({ message: `Net + VAT does not equal the gross amount (difference ${diff.toFixed(2)})`, code: 'invoice_import_amounts_mismatch', field: 'gross_amount' });
        }
        if (imp.lines.length && imp.net_amount !== null) {
            const diff = sum(imp.lines.map((l) => l.net_amount)).minus(imp.net_amount);
            if (!isZero(diff)) throw new BadRequestException({ message: `The line items add up to a different net amount (difference ${diff.toFixed(2)}). Fix the lines or remove them.`, code: 'invoice_import_lines_mismatch', field: 'lines' });
        }

        const description = imp.description || [imp.supplier_name, imp.invoice_number].filter(Boolean).join(' · ') || imp.file_name || 'Imported invoice';
        const hasNet = imp.net_amount !== null;
        const vatPercent = imp.vat_percent !== null
            ? imp.vat_percent.toString()
            : hasNet && imp.vat_amount !== null && !dec(imp.net_amount).isZero() ? round2(dec(imp.vat_amount).dividedBy(imp.net_amount!).times(100)).toString() : undefined;
        const recordDto: CreateLedgerRecordDto = {
            type,
            description: description.slice(0, 500),
            transaction_date: imp.invoice_date.toISOString().slice(0, 10),
            due_date: imp.due_date ? imp.due_date.toISOString().slice(0, 10) : undefined,
            reference_number: imp.invoice_number,
            currency: imp.currency ?? undefined,
            category_id: dto.category_id !== undefined ? dto.category_id : imp.suggested_category_id,
            subcategory_id: dto.subcategory_id,
            company_id: imp.matched_company_id,
            counterparty_name: imp.matched_company_id ? null : imp.supplier_name,
            project_id: dto.project_id,
            branch_id: dto.branch_id,
            payment_method_id: dto.payment_method_id,
            vat_treatment: dto.vat_treatment,
            vat_percent: vatPercent,
            // Keep the printed VAT exactly (no re-rounding from the rate) when net and VAT are both known.
            ...(hasNet
                ? { net_amount: imp.net_amount!.toString(), ...(imp.vat_amount !== null && { vat_amount: imp.vat_amount.toString(), amounts_overridden: true }) }
                : { gross_amount: imp.gross_amount!.toString(), pricing_mode: 'INCLUSIVE' as const }),
            notes: imp.review_notes,
            line_items: imp.lines.length
                ? imp.lines.map((l) => ({ description: l.description, quantity: l.quantity.toString(), unit_price: l.unit_price.toString(), net: l.net_amount.toString(), vat: l.vat_amount.toString(), gross: l.gross_amount.toString() }))
                : null,
            status: dto.status ?? 'POSTED',
            mark_paid: dto.mark_paid,
        };
        const record = await this.records.create(ctx, recordDto, { source: LedgerRecordSource.SUPPLIER_INVOICE_IMPORT, is_manual: false });

        const kind = dto.attachment_kind ?? (type === LedgerRecordType.EXPENSE && !imp.invoice_number ? LedgerAttachmentKind.RECEIPT : LedgerAttachmentKind.INVOICE);
        await this.prisma.ledgerAttachment.create({ data: { record_id: record.id, document_id: imp.document_id, kind, is_original: true, title: imp.file_name, added_by_membership_id: ctx.membership_id } });
        await this.audit.record(ctx, 'ledger.attachment.added', { resource_type: 'ledger_record', resource_id: record.id, metadata: { document_id: imp.document_id, kind, is_original: true, import_id: id } });
        await this.prisma.ledgerInvoiceImport.update({
            where: { id },
            data: { status: LedgerImportStatus.APPROVED, ledger_record_id: record.id, record_type: type, reviewed_by_membership_id: ctx.membership_id, reviewed_at: new Date(), error: null },
        });
        if ((dto.remember_supplier ?? true) && imp.matched_company_id && type === LedgerRecordType.EXPENSE) await this.rememberSupplier(ctx, imp, record.category_id);

        await this.audit.record(ctx, 'ledger.import.approved', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { ledger_record_id: record.id, number: record.number, gross_amount: record.gross_amount.toString(), allow_duplicate: !!dto.allow_duplicate, sensitive: true } });
        this.events.publish(ctx, { event_key: 'finance.invoice_import.approved', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_invoice_import', entity_id: id, payload: { ledger_record_id: record.id, number: record.number } });
        return { import: await this.findOne(ctx, id), record };
    }

    /** Supplier profile: add the printed name / VAT number as aliases and set the default category when it has none. */
    private async rememberSupplier(ctx: OrgContext, imp: LedgerInvoiceImport, categoryId: string | null) {
        const settings = await this.config.settings(ctx.organization_id);
        if (!settings.auto_categorize_suppliers || !imp.matched_company_id) return;
        const profile = await this.prisma.ledgerSupplierProfile.findUnique({ where: { company_id: imp.matched_company_id } });
        const aliases = new Set(profile?.matching_aliases ?? []);
        if (imp.supplier_name) aliases.add(imp.supplier_name);
        const vat = vatKey(imp.supplier_vat_number);
        if (vat) aliases.add(vat);
        const data = {
            matching_aliases: [...aliases].slice(0, 50),
            ...(!profile?.default_category_id && categoryId && { default_category_id: categoryId }),
            ...(!profile?.vat_number && vat && { vat_number: vat }),
        };
        await this.prisma.ledgerSupplierProfile.upsert({
            where: { company_id: imp.matched_company_id },
            create: { organization_id: ctx.organization_id, company_id: imp.matched_company_id, ...data },
            update: data,
        });
        await this.audit.record(ctx, 'ledger.supplier_profile.updated', { resource_type: 'ledger_supplier_profile', resource_id: imp.matched_company_id, metadata: { from_import_id: imp.id, aliases: data.matching_aliases.length, default_category_id: data.default_category_id ?? null } });
    }

    async reject(ctx: OrgContext, id: string, notes: string) {
        await this.getOpen(ctx, id);
        await this.prisma.ledgerInvoiceImport.update({ where: { id }, data: { status: LedgerImportStatus.REJECTED, review_notes: notes, reviewed_by_membership_id: ctx.membership_id, reviewed_at: new Date() } });
        await this.audit.record(ctx, 'ledger.import.rejected', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { review_notes: notes } });
        this.events.publish(ctx, { event_key: 'finance.invoice_import.rejected', module: ModuleKey.INCOME_EXPENSE, entity_kind: 'ledger_invoice_import', entity_id: id });
        return this.findOne(ctx, id);
    }

    async markDuplicate(ctx: OrgContext, id: string, dto: MarkDuplicateDto) {
        const before = await this.getOpen(ctx, id);
        if (dto.duplicate_of_record_id) {
            const r = await this.prisma.ledgerRecord.findFirst({ where: { id: dto.duplicate_of_record_id, organization_id: ctx.organization_id }, select: { id: true } });
            if (!r) throw new NotFoundException({ message: 'Record not found', code: 'ledger_record_not_found' });
        }
        if (dto.duplicate_of_import_id) {
            const i = await this.prisma.ledgerInvoiceImport.findFirst({ where: { id: dto.duplicate_of_import_id, organization_id: ctx.organization_id }, select: { id: true } });
            if (!i || i.id === id) throw new NotFoundException({ message: 'Import not found', code: 'invoice_import_not_found' });
        }
        await this.prisma.ledgerInvoiceImport.update({
            where: { id },
            data: {
                status: LedgerImportStatus.DUPLICATE,
                duplicate_of_record_id: dto.duplicate_of_record_id ?? before.duplicate_of_record_id,
                duplicate_of_import_id: dto.duplicate_of_import_id ?? before.duplicate_of_import_id,
                ...(dto.review_notes !== undefined && { review_notes: dto.review_notes }),
                reviewed_by_membership_id: ctx.membership_id,
                reviewed_at: new Date(),
            },
        });
        await this.audit.record(ctx, 'ledger.import.marked_duplicate', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { duplicate_of_record_id: dto.duplicate_of_record_id ?? before.duplicate_of_record_id, duplicate_of_import_id: dto.duplicate_of_import_id ?? before.duplicate_of_import_id } });
        return this.findOne(ctx, id);
    }

    /** Discard an import that did not become a record (the file stays in Files). */
    async remove(ctx: OrgContext, id: string) {
        const row = await this.get(ctx, id);
        if (row.status === LedgerImportStatus.APPROVED || row.status === LedgerImportStatus.PROCESSING) {
            throw new ConflictException({ message: row.status === LedgerImportStatus.APPROVED ? 'Approved imports are kept with their record' : 'Wait until the file is read', code: 'invoice_import_not_deletable' });
        }
        await this.prisma.ledgerInvoiceImport.delete({ where: { id } });
        await this.audit.record(ctx, 'ledger.import.deleted', { resource_type: 'ledger_invoice_import', resource_id: id, metadata: { file_name: row.file_name, status: row.status, document_id: row.document_id } });
        return { success: true };
    }
}
