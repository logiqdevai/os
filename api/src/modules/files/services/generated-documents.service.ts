import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DocumentSource, DocumentVersionStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { PdfFile } from '@/shared/services/pdf/interfaces/pdf-document.interface';
import { StorageService } from '@/shared/services/storage/storage.service';
import { DocumentsService } from './documents.service';
import { StorePdfInput } from '../interfaces/generated-documents.interface';

const DOC_CREATE = 'documents.documents.create';

/**
 * PDFs other modules generate (proposals, contracts + certificates, invoices), kept as documents through
 * `DocumentsService`. Callers authorize access on their own record (proposal / contract / invoice) before calling.
 */
@Injectable()
export class GeneratedDocumentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly documents: DocumentsService,
        private readonly storage: StorageService,
        private readonly authorization: AuthorizationService,
    ) { }

    /**
     * Context that stores the file: the caller when they may create documents, otherwise the record owner
     * (system flows such as signing completion). Null when neither can — the PDF is then streamed but not stored.
     */
    async storageContext(ctx: OrgContext | null, organizationId: string, ownerMembershipId: string | null): Promise<OrgContext | null> {
        if (ctx?.can(DOC_CREATE)) return ctx;
        if (!ownerMembershipId) return null;
        const owner = await this.authorization.contextFor({ organization_id: organizationId, membership_id: ownerMembershipId, channel: ctx?.channel ?? 'automation' });
        return owner.can(DOC_CREATE) ? owner : null;
    }

    /** Store through 17 Files (new document, or a new version of `document_id`). */
    async store(ctx: OrgContext, input: StorePdfInput) {
        if (!ctx.can(DOC_CREATE)) throw new ForbiddenException({ message: 'Storing the PDF needs documents.documents.create', code: 'permission_denied', permissions: [DOC_CREATE] });
        const existing = input.document_id
            ? await this.prisma.document.findFirst({ where: { id: input.document_id, organization_id: ctx.organization_id, deleted_at: null }, select: { id: true } })
            : null;
        if (existing) {
            return this.documents.upload(
                ctx,
                { buffer: input.buffer, originalname: input.filename, mimetype: 'application/pdf', size: input.buffer.length },
                { document_id: existing.id, change_note: 'Regenerated' },
                { source: DocumentSource.GENERATED, source_module: input.source_module, role: input.role },
            );
        }
        return this.documents.attachToEntity(ctx, {
            buffer: input.buffer, filename: input.filename, mimetype: 'application/pdf', title: input.title,
            entity_type: input.entity_type, entity_id: input.entity_id, role: input.role,
            company_id: input.company_id ?? undefined, project_id: input.project_id ?? undefined, customer_visible: input.customer_visible,
            source: DocumentSource.GENERATED, source_module: input.source_module,
        });
    }

    /** Stream a stored PDF (current version). The caller has authorized access to the owning record. */
    async streamStored(organizationId: string, documentId: string, disposition: 'inline' | 'attachment' = 'attachment'): Promise<PdfFile> {
        const doc = await this.prisma.document.findFirst({
            where: { id: documentId, organization_id: organizationId, deleted_at: null },
            include: { current_version: true },
        });
        const v = doc?.current_version;
        if (!v || v.status !== DocumentVersionStatus.AVAILABLE) throw new NotFoundException({ message: 'The stored PDF is not available', code: 'pdf_not_available' });
        return { stream: await this.storage.getStream(v.storage_key), filename: v.filename, mimetype: v.mimetype || 'application/pdf', size: Number(v.size_bytes), disposition };
    }

    /** Bytes of a stored document (e.g. a drawn signature image to embed); null when unavailable. */
    async readStored(organizationId: string, documentId: string): Promise<Buffer | null> {
        try {
            const file = await this.streamStored(organizationId, documentId);
            const chunks: Buffer[] = [];
            for await (const chunk of file.stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            return Buffer.concat(chunks);
        } catch {
            return null;
        }
    }
}
