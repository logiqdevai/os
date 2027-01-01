import { Injectable, Logger } from '@nestjs/common';
import { Readable } from 'stream';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { StorageService } from '@/shared/services/storage/storage.service';
import { PdfBranding, PdfDocumentModel, PdfFile } from './interfaces/pdf-document.interface';
import { renderPdf } from './pdf-renderer';

const LOGO_TTL_MS = 10 * 60_000;
const LOGO_MAX_BYTES = 1_000_000;

/**
 * PDF rendering with organization branding (03 proposals, 04 contracts + certificates, 08 invoices).
 * Storing a generated PDF as a document belongs to 17 Files (`GeneratedDocumentsService`).
 */
@Injectable()
export class PdfService {
    private readonly logger = new Logger(PdfService.name);
    private readonly logos = new Map<string, { at: number; logo: PdfBranding['logo'] }>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly storage: StorageService,
    ) { }

    render(model: PdfDocumentModel) {
        return renderPdf(model);
    }

    /** Organization branding (01 §15): name, primary color, logo, footer. */
    async branding(organizationId: string): Promise<PdfBranding> {
        const org = await this.prisma.organization.findUniqueOrThrow({
            where: { id: organizationId },
            select: { display_name: true, legal_name: true, logo_key: true, branding: true, contact_email: true, website: true, address: true },
        });
        const b = (org.branding ?? {}) as Record<string, unknown>;
        const addr = (org.address ?? {}) as Record<string, unknown>;
        const address = ['line1', 'street', 'city', 'postal_code', 'country'].map((k) => addr[k]).filter((v) => typeof v === 'string' && v).join(', ');
        const footer = (typeof b.email_footer === 'string' && b.email_footer) || [org.legal_name, address, org.contact_email, org.website].filter(Boolean).join(' · ');
        return {
            organization_name: org.display_name || org.legal_name,
            primary_color: typeof b.primary_color === 'string' ? b.primary_color : null,
            logo: await this.logo(org.logo_key),
            footer,
        };
    }

    /** Read the light logo from storage by key (keys are versioned, so cache by key); 1 MB, PNG/JPEG only; failures just drop the logo. */
    private async logo(key: string | null): Promise<PdfBranding['logo']> {
        if (!key) return null;
        const cached = this.logos.get(key);
        if (cached && Date.now() - cached.at < LOGO_TTL_MS) return cached.logo;
        let logo: PdfBranding['logo'] = null;
        try {
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of await this.storage.getStream(key)) {
                size += (chunk as Buffer).length;
                if (size > LOGO_MAX_BYTES) break;
                chunks.push(chunk as Buffer);
            }
            if (size <= LOGO_MAX_BYTES) {
                const bytes = new Uint8Array(Buffer.concat(chunks));
                if (bytes[0] === 0x89 && bytes[1] === 0x50) logo = { bytes, type: 'png' };
                else if (bytes[0] === 0xff && bytes[1] === 0xd8) logo = { bytes, type: 'jpg' };
            }
        } catch (error) {
            this.logger.debug(`logo not loaded: ${(error as Error).message}`);
        }
        this.logos.set(key, { at: Date.now(), logo });
        return logo;
    }

    /** Wrap freshly rendered bytes for streaming. */
    fromBuffer(buffer: Buffer, filename: string, disposition: 'inline' | 'attachment' = 'attachment'): PdfFile {
        return { stream: Readable.from(buffer), filename, mimetype: 'application/pdf', size: buffer.length, disposition };
    }
}
