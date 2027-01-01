import { NotFoundException } from '@nestjs/common';
import { StorageService } from '@/shared/services/storage/storage.service';
import { parseCsv } from './csv-parse.utils';

/** Rows of an uploaded import file; 404 when the file has already been cleaned up. */
export async function readStoredCsv(storage: StorageService, key: string): Promise<string[][]> {
    const stream = await storage.getStream(key).catch(() => null);
    if (!stream) throw new NotFoundException({ message: 'The uploaded file is no longer available. Upload it again.', code: 'import_file_missing' });
    const chunks: Buffer[] = [];
    for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    return parseCsv(Buffer.concat(chunks).toString('utf8'));
}
