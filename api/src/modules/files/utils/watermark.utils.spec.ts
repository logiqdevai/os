import { PDFDocument } from 'pdf-lib';
import { canWatermark, watermarkFile } from './watermark.utils';

/** 1×1 transparent PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

describe('watermark utils', () => {
    it('knows which types it can watermark', () => {
        expect(canWatermark('application/pdf')).toBe(true);
        expect(canWatermark('image/png')).toBe(true);
        expect(canWatermark('IMAGE/JPEG')).toBe(true);
        expect(canWatermark('image/gif')).toBe(false);
        expect(canWatermark('application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toBe(false);
        expect(canWatermark(null)).toBe(false);
    });

    it('stamps every page of a PDF and keeps the page count', async () => {
        const src = await PDFDocument.create();
        src.addPage([595, 842]);
        src.addPage([842, 595]);
        const out = await watermarkFile(Buffer.from(await src.save()), 'application/pdf', 'report.pdf', 'Acme - Shared with ana@example.com - 2026-12-31');
        expect(out.mimetype).toBe('application/pdf');
        expect(out.filename).toBe('report.pdf');
        const pdf = await PDFDocument.load(out.bytes);
        expect(pdf.getPageCount()).toBe(2);
        expect(out.bytes.length).toBeGreaterThan(0);
    });

    it('serves an image as a one-page watermarked PDF of the same size', async () => {
        const out = await watermarkFile(PNG, 'image/png', 'logo.png', 'Shared with shared link');
        expect(out.mimetype).toBe('application/pdf');
        expect(out.filename).toBe('logo.pdf');
        const pdf = await PDFDocument.load(out.bytes);
        expect(pdf.getPageCount()).toBe(1);
        expect(pdf.getPage(0).getSize()).toEqual({ width: 1, height: 1 });
    });

    it('refuses files it cannot read instead of serving them unmarked', async () => {
        await expect(watermarkFile(Buffer.from('not a pdf'), 'application/pdf', 'x.pdf', 'mark')).rejects.toThrow();
        await expect(watermarkFile(Buffer.from('x'), 'text/plain', 'x.txt', 'mark')).rejects.toThrow();
    });
});
