import { degrees, PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';

/**
 * Watermarks for files served through share links (17 §8). Built on pdf-lib, the PDF library the API already uses:
 * - PDF files get the watermark drawn on every page;
 * - PNG and JPEG images are placed on a page of their own size with the watermark on top, and served as PDF.
 * Other file types cannot be watermarked; a share that requires a watermark does not serve them at all.
 */
const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/jpg'];

export function canWatermark(mimetype: string | null | undefined): boolean {
    const m = (mimetype ?? '').toLowerCase();
    return m === 'application/pdf' || IMAGE_MIMES.includes(m);
}

/** Filename a watermarked copy is served under (images become PDFs). */
export function watermarkedName(filename: string, mimetype: string): string {
    return mimetype.toLowerCase() === 'application/pdf' ? filename : `${filename.replace(/\.[^.]+$/, '')}.pdf`;
}

/** The standard PDF fonts only encode Latin-1: strip accents and replace anything else (names, emails, dates stay readable). */
function latin1(text: string) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}

function stamp(page: PDFPage, font: PDFFont, text: string) {
    const { width, height } = page.getSize();
    const diagonal = Math.sqrt(width * width + height * height);
    // Large diagonal text across the page, sized to fit the diagonal.
    const size = Math.max(10, Math.min(48, (diagonal * 0.7) / Math.max(1, font.widthOfTextAtSize(text, 1))));
    const textWidth = font.widthOfTextAtSize(text, size);
    const angle = Math.atan2(height, width);
    const x = width / 2 - (Math.cos(angle) * textWidth) / 2 + (Math.sin(angle) * size) / 2;
    const y = height / 2 - (Math.sin(angle) * textWidth) / 2 - (Math.cos(angle) * size) / 2;
    page.drawText(text, { x, y, size, font, color: rgb(0.5, 0.5, 0.5), opacity: 0.22, rotate: degrees((angle * 180) / Math.PI) });
    // Small line at the bottom so the mark survives cropping of the middle.
    const small = Math.max(6, Math.min(9, width / 70));
    page.drawText(text, { x: 12, y: 8, size: small, font, color: rgb(0.35, 0.35, 0.35), opacity: 0.6 });
}

/**
 * Returns the watermarked bytes and the type they are served as. Throws when the file cannot be parsed (for example an
 * encrypted PDF): the caller must then refuse to serve it rather than hand out an unwatermarked copy.
 */
export async function watermarkFile(bytes: Buffer, mimetype: string, filename: string, text: string): Promise<{ bytes: Buffer; mimetype: string; filename: string }> {
    const m = mimetype.toLowerCase();
    const mark = latin1(text).slice(0, 160);
    if (m === 'application/pdf') {
        const pdf = await PDFDocument.load(bytes);
        const font = await pdf.embedFont(StandardFonts.HelveticaBold);
        for (const page of pdf.getPages()) stamp(page, font, mark);
        return { bytes: Buffer.from(await pdf.save()), mimetype: 'application/pdf', filename };
    }
    if (IMAGE_MIMES.includes(m)) {
        const pdf = await PDFDocument.create();
        const image = m === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
        const page = pdf.addPage([image.width, image.height]);
        page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
        stamp(page, await pdf.embedFont(StandardFonts.HelveticaBold), mark);
        return { bytes: Buffer.from(await pdf.save()), mimetype: 'application/pdf', filename: watermarkedName(filename, mimetype) };
    }
    throw new Error(`Files of type ${mimetype} cannot be watermarked`);
}
