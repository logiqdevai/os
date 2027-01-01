import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { DownloadTokenPayload } from '../interfaces/download-token.interface';

function key() {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is required to sign download links');
    return createHash('sha256').update(`logiqdev:document-download:v1:${secret}`).digest();
}

export function signDownloadToken(payload: DownloadTokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', key()).update(body).digest('base64url');
    return `${body}.${sig}`;
}

export function verifyDownloadToken(token: string): DownloadTokenPayload | null {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = createHmac('sha256', key()).update(body).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
        const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as DownloadTokenPayload;
        if (!payload.v || !payload.o || payload.e * 1000 < Date.now()) return null;
        return payload;
    } catch {
        return null;
    }
}
