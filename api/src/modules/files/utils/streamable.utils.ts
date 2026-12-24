import { StreamableFile } from '@nestjs/common';
import { Readable } from 'stream';
import { safeFilename, safeServeAs } from './file-policy.utils';

/**
 * StreamableFile with a safe Content-Disposition (ASCII fallback + RFC 5987 UTF-8 name) and a safe Content-Type:
 * HTML, SVG, XML and scripts are never rendered inline from the API origin (see safeServeAs).
 * Routes that stream user files also send `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
 */
export function streamable(file: { stream: Readable; filename: string; mimetype: string; size?: number; disposition: 'inline' | 'attachment' }) {
    const ascii = safeFilename(file.filename);
    const serve = safeServeAs(file.mimetype, file.disposition);
    return new StreamableFile(file.stream, {
        type: serve.type,
        length: file.size,
        disposition: `${serve.disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    });
}

